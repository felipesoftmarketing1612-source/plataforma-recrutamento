import hashlib, hmac, os, secrets
from datetime import date, time, datetime, timedelta, timezone
from typing import Optional
import resend
import hmac

import jwt
from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, Date, String, Text, Time, create_engine, select, DateTime, Integer, ForeignKey
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from datetime import datetime

url = os.getenv("DATABASE_URL", "postgresql://app:app@localhost:5432/recrutamento")
url = url.replace("postgres://", "postgresql://", 1).replace("postgresql://", "postgresql+psycopg://", 1)
engine = create_engine(url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine)

JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)  # defina JWT_SECRET em produção
TOKEN_HOURS = 12


class Base(DeclarativeBase):
    pass

class RecruiterVerification(Base):
    __tablename__ = "recruiter_verifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    recruiter_id: Mapped[int] = mapped_column(
        ForeignKey("recruiters.id", ondelete="CASCADE"),
        index=True
    )
    code_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)



class Recruiter(Base):
    __tablename__ = "recruiters"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200), unique=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20), default="recruiter")
    approved: Mapped[bool] = mapped_column(Boolean, default=False)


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


STATUSES = {"Agendado", "Aprovado", "Reprovado", "Desistiu", "Não compareceu", "Banco de Talentos", "Declinou"}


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


def hash_password(p: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(p.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}${h.hex()}"


def check_password(p: str, stored: str) -> bool:
    try:
        salt, h = stored.split("$")
        calc = hashlib.scrypt(p.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
        return hmac.compare_digest(calc.hex(), h)
    except Exception:
        return False


def public(r: Recruiter) -> dict:
    return {"id": r.id, "name": r.name, "email": r.email, "role": r.role}


Base.metadata.create_all(engine)


def seed_admin():
    email, password = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
    if not email or not password:
        return
    with SessionLocal() as s:
        if not s.scalar(select(Recruiter).where(Recruiter.email == email.lower())):
            s.add(Recruiter(name=os.getenv("ADMIN_NAME", "Administrador"), email=email.lower(),
                            password_hash=hash_password(password), role="admin", approved=True))
            s.commit()


seed_admin()


def db():
    with SessionLocal() as s:
        yield s


bearer = HTTPBearer(auto_error=False)


def current_user(cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer), s: Session = Depends(db)) -> Recruiter:
    if not cred:
        raise HTTPException(401, "Não autenticado.")
    try:
        data = jwt.decode(cred.credentials, JWT_SECRET, algorithms=["HS256"])
        user = s.get(Recruiter, int(data["sub"]))
    except Exception:
        raise HTTPException(401, "Sessão inválida ou expirada.")
    if not user or not user.approved:
        raise HTTPException(401, "Sessão inválida ou expirada.")
    return user


def admin_only(u: Recruiter = Depends(current_user)) -> Recruiter:
    if u.role != "admin":
        raise HTTPException(403, "Apenas administradores.")
    return u

def gerar_codigo():
    return str(secrets.randbelow(1000000)).zfill(6)

def gerar_hash_codigo(codigo):
     return hashlib.sha256(codigo.encode()).hexdigest()

def validar_codigo(codigo_digitado, codigo_hash):
    hash_digitado = gerar_hash_codigo(codigo_digitado)

    return secrets.compare_digest(hash_digitado, codigo_hash)

def enviar_codigo_email(email_destino, codigo):
    try:
        resend.api_key = os.environ["RESEND_API_KEY"]

        params = {
            "from": "Sistema <onboarding@resend.dev>",
            "to": [email_destino],
            "subject": "Código de segurança - Seu Sistema",
            "html": f"""
                <div style="font-family: Arial; padding: 20px;">
                    <h2>Verificação de segurança</h2>
                    <p>Seu código de acesso é:</p>
                    <h1 style="letter-spacing: 8px;">
                        {codigo}
                    </h1>
                    <p>Este código expira em 5 minutos.</p>
                    <p>Se você não solicitou este código,
                    ignore este e-mail.</p>
                </div>
            """
        }

        resposta = resend.Emails.send(params)

        return {
            "sucesso": True,
            "resposta": resposta
        }

    except Exception as erro:
        print("Erro ao enviar e-mail:", erro)

        return {
            "sucesso": False,
            "mensagem": "Não foi possível enviar o código."
        }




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
    s.add(Recruiter(name=d.name.strip(), email=email, password_hash=hash_password(d.password)))
    s.commit()
    return {"message": "Cadastro enviado. Aguarde a aprovação de um administrador."}


@api.post("/auth/login")
def login(d: LoginIn, s: Session = Depends(db)):
    email = d.email.strip().lower()

    u = s.scalar(
        select(Recruiter).where(Recruiter.email == email)
    )

    if not u or not check_password(d.password, u.password_hash):
        raise HTTPException(401, "E-mail ou senha inválidos.")

    if not u.approved:
        raise HTTPException(403, "Seu cadastro ainda aguarda aprovação.")

    now = datetime.now(timezone.utc)

    previous = s.scalar(
        select(RecruiterVerification)
        .where(
            RecruiterVerification.recruiter_id == u.id,
            RecruiterVerification.used == False
        )
        .order_by(RecruiterVerification.created_at.desc())
    )

    if previous and previous.created_at > now - timedelta(seconds=60):
        raise HTTPException(429, "Aguarde 60 segundos para solicitar outro código.")

    s.query(RecruiterVerification).filter(
        RecruiterVerification.recruiter_id == u.id,
        RecruiterVerification.used == False
    ).update({"used": True})

    code = generate_otp()

    verification = RecruiterVerification(
        recruiter_id=u.id,
        code_hash=hash_otp(u.id, code),
        created_at=now,
        expires_at=now + timedelta(minutes=5),
        attempts=0,
        used=False
    )

    s.add(verification)
    s.commit()

    try:
        resend.api_key = os.getenv("RESEND_API_KEY")

        resend.Emails.send({
            "from": os.getenv("RESEND_FROM_EMAIL"),
            "to": [u.email],
            "subject": "Código de verificação",
            "html": f"""
                <h2>Confirmação de acesso</h2>
                <p>Seu código de verificação é:</p>
                <h1>{code}</h1>
                <p>Este código expira em 5 minutos.</p>
            """
        })

    except Exception:
        s.delete(verification)
        s.commit()
        raise HTTPException(500, "Erro ao enviar código por e-mail.")

    return {
        "message": "Código enviado para seu e-mail.",
        "verification_required": True
    }

@api.get("/auth/pending")
def pending(_: Recruiter = Depends(admin_only), s: Session = Depends(db)):
    rows = s.scalars(select(Recruiter).where(Recruiter.approved == False).order_by(Recruiter.id)).all()  # noqa: E712
    return [public(r) for r in rows]


@api.patch("/auth/{rid}/approve")
def approve(rid: int, _: Recruiter = Depends(admin_only), s: Session = Depends(db)):
    r = s.get(Recruiter, rid)
    if not r:
        raise HTTPException(404, "Cadastro não encontrado.")
    r.approved = True
    s.commit()
    return public(r)


@api.get("/recruiters")
def recruiters(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    rows = s.scalars(select(Recruiter).where(Recruiter.approved == True).order_by(Recruiter.name)).all()  # noqa: E712
    return [{"id": r.id, "name": r.name} for r in rows]


def check_status(status: str):
    if status not in STATUSES:
        raise HTTPException(422, "Status inválido.")


@api.get("/candidates", response_model=list[CandidateOut])
def list_candidates(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    return s.scalars(select(Candidate).order_by(Candidate.interview_date.desc(), Candidate.interview_time)).all()


@api.post("/candidates", response_model=CandidateOut, status_code=201)
def create_candidate(c: CandidateIn, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    check_status(c.status)
    if s.scalar(select(Candidate).where(Candidate.cpf == c.cpf)):
        raise HTTPException(409, "CPF já cadastrado.")
    o = Candidate(**c.model_dump())
    s.add(o)
    s.commit()
    s.refresh(o)
    return o


@api.patch("/candidates/{cid}", response_model=CandidateOut)
def update_candidate(cid: int, c: CandidateIn, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    check_status(c.status)
    o = s.get(Candidate, cid)
    if not o:
        raise HTTPException(404, "Candidato não encontrado.")
    dup = s.scalar(select(Candidate).where(Candidate.cpf == c.cpf, Candidate.id != cid))
    if dup:
        raise HTTPException(409, "CPF já cadastrado.")
    for k, v in c.model_dump().items():
        setattr(o, k, v)
    s.commit()
    s.refresh(o)
    return o


@api.delete("/candidates/{cid}", status_code=204)
def delete_candidate(cid: int, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    o = s.get(Candidate, cid)
    if not o:
        raise HTTPException(404, "Candidato não encontrado.")
    s.delete(o)
    s.commit()


app = FastAPI(title="Plataforma de Recrutamento")
app.include_router(api)
app.mount("/", StaticFiles(directory="static", html=True), name="static")
