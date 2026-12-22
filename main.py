import hashlib
import hmac
import os
import secrets
from datetime import date, time, datetime, timedelta, timezone
from typing import Optional

import jwt
import resend
from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Time,
    create_engine,
    select,
    update,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker


# ---------------------------------------------------------------------
# Configuração do banco e autenticação
# ---------------------------------------------------------------------

url = os.getenv(
    "DATABASE_URL",
    "postgresql://app:app@localhost:5432/recrutamento",
)
url = url.replace("postgres://", "postgresql://", 1)
url = url.replace(
    "postgresql://",
    "postgresql+psycopg://",
    1,
)

engine = create_engine(url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine)

# Configure JWT_SECRET como variável permanente no Railway.
# O fallback mantém compatibilidade, mas tokens serão invalidados
# quando a aplicação reiniciar se a variável não estiver configurada.
JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_HOURS = 12

OTP_EXPIRATION_MINUTES = 5
OTP_RESEND_WAIT_SECONDS = 60
OTP_MAX_ATTEMPTS = 5


class Base(DeclarativeBase):
    pass


# ---------------------------------------------------------------------
# Modelos SQLAlchemy
# ---------------------------------------------------------------------

class Recruiter(Base):
    __tablename__ = "recruiters"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200), unique=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20), default="recruiter")
    approved: Mapped[bool] = mapped_column(Boolean, default=False)


class RecruiterVerification(Base):
    __tablename__ = "recruiter_verifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    recruiter_id: Mapped[int] = mapped_column(
        ForeignKey("recruiters.id", ondelete="CASCADE"),
        index=True,
    )
    code_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


class Candidate(Base):
    __tablename__ = "candidates"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    phone: Mapped[Optional[str]] = mapped_column(String(30))
    cpf: Mapped[str] = mapped_column(String(14), unique=True)
    address: Mapped[Optional[str]] = mapped_column(String(300))
    birth_date: Mapped[Optional[date]] = mapped_column(Date)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    job_vacancy: Mapped[str] = mapped_column(String(150))
    interview_date: Mapped[date] = mapped_column(Date)
    interview_time: Mapped[time] = mapped_column(Time)
    recruiter_name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(30), default="Agendado")


# ---------------------------------------------------------------------
# Schemas Pydantic
# ---------------------------------------------------------------------

STATUSES = {
    "Agendado",
    "Aprovado",
    "Reprovado",
    "Desistiu",
    "Não compareceu",
    "Banco de Talentos",
    "Declinou",
}


class CandidateIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: Optional[str] = None
    phone: Optional[str] = None
    cpf: str = Field(min_length=1, max_length=14)
    address: Optional[str] = None
    birth_date: Optional[date] = None
    notes: Optional[str] = None
    job_vacancy: str = "Operador de Telemarketing"
    interview_date: date
    interview_time: time
    recruiter_name: str
    status: str = "Agendado"


class CandidateOut(CandidateIn):
    id: int
    model_config = {"from_attributes": True}


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=12, max_length=128)


class LoginIn(BaseModel):
    email: str
    password: str


class Verify2FAIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    code: str = Field(pattern=r"^\d{6}$")


# ---------------------------------------------------------------------
# Funções de senha, OTP e e-mail
# ---------------------------------------------------------------------

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    password_hash = hashlib.scrypt(
        password.encode(),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
    )
    return f"{salt.hex()}${password_hash.hex()}"


def check_password(password: str, stored: str) -> bool:
    try:
        salt, stored_hash = stored.split("$")
        calculated = hashlib.scrypt(
            password.encode(),
            salt=bytes.fromhex(salt),
            n=2**14,
            r=8,
            p=1,
        )
        return hmac.compare_digest(calculated.hex(), stored_hash)
    except Exception:
        return False


def generate_otp() -> str:
    """Gera um código numérico aleatório de seis dígitos."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(recruiter_id: int, code: str) -> str:
    """Protege o OTP com HMAC-SHA256 e uma chave secreta do ambiente."""
    key = os.getenv("OTP_HMAC_KEY")

    if not key:
        raise RuntimeError("A variável OTP_HMAC_KEY não está configurada.")

    message = f"{recruiter_id}:{code}".encode("utf-8")

    return hmac.new(
        key.encode("utf-8"),
        message,
        hashlib.sha256,
    ).hexdigest()


def send_otp_email(destination_email: str, code: str) -> bool:
    """Envia o código usando a conta configurada no Resend."""
    api_key = os.getenv("RESEND_API_KEY")
    from_email = os.getenv("RESEND_FROM_EMAIL")

    if not api_key:
        print("RESEND_API_KEY não está configurada.")
        return False

    if not from_email:
        print("RESEND_FROM_EMAIL não está configurada.")
        return False

    try:
        resend.api_key = api_key

        resend.Emails.send({
            "from": from_email,
            "to": [destination_email],
            "subject": "Código de segurança - Plataforma de Recrutamento",
            "html": f"""
                <div style="font-family: Arial, sans-serif; padding: 20px;">
                    <h2>Verificação de segurança</h2>
                    <p>Seu código de acesso é:</p>
                    <h1 style="letter-spacing: 8px;">{code}</h1>
                    <p>Este código expira em {OTP_EXPIRATION_MINUTES} minutos.</p>
                    <p>Se você não solicitou este código, ignore este e-mail.</p>
                </div>
            """,
        })

        return True

    except Exception as error:
        # Não registra o código nem chaves secretas nos logs.
        print("Falha ao enviar e-mail pelo Resend:", str(error))
        return False


def public(recruiter: Recruiter) -> dict:
    return {
        "id": recruiter.id,
        "name": recruiter.name,
        "email": recruiter.email,
        "role": recruiter.role,
    }


# ---------------------------------------------------------------------
# Criação das tabelas
# Todas as classes de modelo precisam estar declaradas antes desta linha.
# create_all cria tabelas ausentes; não altera colunas de tabelas existentes.
# ---------------------------------------------------------------------

Base.metadata.create_all(engine)


def seed_admin():
    email = os.getenv("ADMIN_EMAIL")
    password = os.getenv("ADMIN_PASSWORD")

    if not email or not password:
        return

    normalized_email = email.strip().lower()

    with SessionLocal() as session:
        existing = session.scalar(
            select(Recruiter).where(Recruiter.email == normalized_email)
        )

        if not existing:
            session.add(
                Recruiter(
                    name=os.getenv("ADMIN_NAME", "Administrador"),
                    email=normalized_email,
                    password_hash=hash_password(password),
                    role="admin",
                    approved=True,
                )
            )
            session.commit()


seed_admin()


# ---------------------------------------------------------------------
# Dependências de autenticação
# ---------------------------------------------------------------------

def db():
    with SessionLocal() as session:
        yield session


bearer = HTTPBearer(auto_error=False)


def current_user(
    cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    s: Session = Depends(db),
) -> Recruiter:
    if not cred:
        raise HTTPException(401, "Não autenticado.")

    try:
        data = jwt.decode(
            cred.credentials,
            JWT_SECRET,
            algorithms=["HS256"],
        )
        user = s.get(Recruiter, int(data["sub"]))
    except Exception:
        raise HTTPException(401, "Sessão inválida ou expirada.")

    if not user or not user.approved:
        raise HTTPException(401, "Sessão inválida ou expirada.")

    return user


def admin_only(
    user: Recruiter = Depends(current_user),
) -> Recruiter:
    if user.role != "admin":
        raise HTTPException(403, "Apenas administradores.")

    return user


def create_access_token(recruiter: Recruiter) -> str:
    expiration = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)

    return jwt.encode(
        {
            "sub": str(recruiter.id),
            "exp": expiration,
        },
        JWT_SECRET,
        algorithm="HS256",
    )


# ---------------------------------------------------------------------
# Rotas
# ---------------------------------------------------------------------

api = APIRouter(prefix="/api")


@api.get("/health")
def health(s: Session = Depends(db)):
    s.execute(select(1))
    return {"ok": True}


@api.post("/auth/register", status_code=201)
def register(d: RegisterIn, s: Session = Depends(db)):
    email = d.email.strip().lower()

    if s.scalar(select(Recruiter).where(Recruiter.email == email)):
        raise HTTPException(409, "E-mail já cadastrado.")

    s.add(
        Recruiter(
            name=d.name.strip(),
            email=email,
            password_hash=hash_password(d.password),
        )
    )
    s.commit()

    return {
        "message": "Cadastro enviado. Aguarde a aprovação de um administrador."
    }


@api.post("/auth/login")
def login(d: LoginIn, s: Session = Depends(db)):
    email = d.email.strip().lower()

    recruiter = s.scalar(
        select(Recruiter).where(Recruiter.email == email)
    )

    if not recruiter or not check_password(
        d.password,
        recruiter.password_hash,
    ):
        raise HTTPException(401, "E-mail ou senha inválidos.")

    if not recruiter.approved:
        raise HTTPException(
            403,
            "Seu cadastro ainda aguarda aprovação.",
        )

    now = datetime.now(timezone.utc)

    # Verifica se há código ativo enviado nos últimos 60 segundos.
    previous = s.scalar(
        select(RecruiterVerification)
        .where(
            RecruiterVerification.recruiter_id == recruiter.id,
            RecruiterVerification.used.is_(False),
        )
        .order_by(RecruiterVerification.created_at.desc())
    )

    if previous and previous.created_at > now - timedelta(
        seconds=OTP_RESEND_WAIT_SECONDS
    ):
        raise HTTPException(
            429,
            "Aguarde 60 segundos antes de solicitar outro código.",
        )

    # Invalida códigos anteriores ainda não utilizados.
    s.execute(
        update(RecruiterVerification)
        .where(
            RecruiterVerification.recruiter_id == recruiter.id,
            RecruiterVerification.used.is_(False),
        )
        .values(used=True)
    )

    code = generate_otp()

    verification = RecruiterVerification(
        recruiter_id=recruiter.id,
        code_hash=hash_otp(recruiter.id, code),
        created_at=now,
        expires_at=now + timedelta(minutes=OTP_EXPIRATION_MINUTES),
        attempts=0,
        used=False,
    )

    s.add(verification)
    s.commit()
    s.refresh(verification)

    email_sent = send_otp_email(recruiter.email, code)

    if not email_sent:
        verification.used = True
        s.commit()
        raise HTTPException(
            502,
            "Não foi possível enviar o código por e-mail. Verifique a configuração do Resend.",
        )

    return {
        "message": "Código enviado para seu e-mail.",
        "verification_required": True,
    }


@api.post("/auth/verify-2fa")
def verify_2fa(d: Verify2FAIn, s: Session = Depends(db)):
    email = d.email.strip().lower()

    recruiter = s.scalar(
        select(Recruiter).where(Recruiter.email == email)
    )

    if not recruiter or not recruiter.approved:
        raise HTTPException(401, "Verificação inválida.")

    # Bloqueia a linha durante a validação para reduzir condições de corrida.
    verification = s.scalar(
        select(RecruiterVerification)
        .where(
            RecruiterVerification.recruiter_id == recruiter.id,
            RecruiterVerification.used.is_(False),
        )
        .order_by(RecruiterVerification.created_at.desc())
        .with_for_update()
    )

    if not verification:
        raise HTTPException(
            400,
            "Não há código pendente. Faça login novamente.",
        )

    now = datetime.now(timezone.utc)

    if verification.expires_at <= now:
        verification.used = True
        s.commit()
        raise HTTPException(
            400,
            "Código expirado. Faça login novamente.",
        )

    if verification.attempts >= OTP_MAX_ATTEMPTS:
        verification.used = True
        s.commit()
        raise HTTPException(
            429,
            "Limite de tentativas atingido. Faça login novamente.",
        )

    expected_hash = hash_otp(recruiter.id, d.code)

    if not hmac.compare_digest(
        verification.code_hash,
        expected_hash,
    ):
        verification.attempts += 1

        if verification.attempts >= OTP_MAX_ATTEMPTS:
            verification.used = True

        s.commit()
        raise HTTPException(401, "Código incorreto.")

    # Código correto: marca como utilizado antes de liberar o token.
    verification.used = True
    s.commit()

    access_token = create_access_token(recruiter)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "recruiter": public(recruiter),
    }


@api.get("/auth/pending")
def pending(
    _: Recruiter = Depends(admin_only),
    s: Session = Depends(db),
):
    rows = s.scalars(
        select(Recruiter)
        .where(Recruiter.approved.is_(False))
        .order_by(Recruiter.id)
    ).all()

    return [public(recruiter) for recruiter in rows]


@api.patch("/auth/{rid}/approve")
def approve(
    rid: int,
    _: Recruiter = Depends(admin_only),
    s: Session = Depends(db),
):
    recruiter = s.get(Recruiter, rid)

    if not recruiter:
        raise HTTPException(404, "Cadastro não encontrado.")

    recruiter.approved = True
    s.commit()

    return public(recruiter)


@api.get("/recruiters")
def recruiters(
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    rows = s.scalars(
        select(Recruiter)
        .where(Recruiter.approved.is_(True))
        .order_by(Recruiter.name)
    ).all()

    return [
        {"id": recruiter.id, "name": recruiter.name}
        for recruiter in rows
    ]


def check_status(status: str):
    if status not in STATUSES:
        raise HTTPException(422, "Status inválido.")


@api.get("/candidates", response_model=list[CandidateOut])
def list_candidates(
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    return s.scalars(
        select(Candidate).order_by(
            Candidate.interview_date.desc(),
            Candidate.interview_time,
        )
    ).all()


@api.post(
    "/candidates",
    response_model=CandidateOut,
    status_code=201,
)
def create_candidate(
    c: CandidateIn,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    check_status(c.status)

    if s.scalar(select(Candidate).where(Candidate.cpf == c.cpf)):
        raise HTTPException(409, "CPF já cadastrado.")

    candidate = Candidate(**c.model_dump())
    s.add(candidate)
    s.commit()
    s.refresh(candidate)

    return candidate


@api.patch("/candidates/{cid}", response_model=CandidateOut)
def update_candidate(
    cid: int,
    c: CandidateIn,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    check_status(c.status)

    candidate = s.get(Candidate, cid)

    if not candidate:
        raise HTTPException(404, "Candidato não encontrado.")

    duplicate = s.scalar(
        select(Candidate).where(
            Candidate.cpf == c.cpf,
            Candidate.id != cid,
        )
    )

    if duplicate:
        raise HTTPException(409, "CPF já cadastrado.")

    for key, value in c.model_dump().items():
        setattr(candidate, key, value)

    s.commit()
    s.refresh(candidate)

    return candidate


@api.delete("/candidates/{cid}", status_code=204)
def delete_candidate(
    cid: int,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    candidate = s.get(Candidate, cid)

    if not candidate:
        raise HTTPException(404, "Candidato não encontrado.")

    s.delete(candidate)
    s.commit()


# ---------------------------------------------------------------------
# Aplicação FastAPI
# ---------------------------------------------------------------------

app = FastAPI(title="Plataforma de Recrutamento")
app.include_router(api)
app.mount("/", StaticFiles(directory="static", html=True), name="static")
