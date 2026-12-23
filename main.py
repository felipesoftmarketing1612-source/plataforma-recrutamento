import hashlib
import hmac
import os
import secrets

from datetime import date, time, datetime, timedelta, timezone
from typing import Optional

import jwt

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles

from pydantic import BaseModel, Field

from sqlalchemy import (
    Boolean,
    Date,
    String,
    Text,
    Time,
    create_engine,
    select,
    Integer,
    ForeignKey,
    text,
)

from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    mapped_column,
    sessionmaker,
    relationship,
)


# ============================================================
# CONFIGURAÇÃO DO BANCO DE DADOS E DO TOKEN
# ============================================================

# No Railway, configure DATABASE_URL com a referência do PostgreSQL.
# Não use um banco local como fallback em produção.
DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError(
        "A variável DATABASE_URL não está configurada. "
        "Configure-a no serviço backend do Railway."
    )

# Compatibilidade com URLs fornecidas por diferentes provedores.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace(
        "postgresql://",
        "postgresql+psycopg://",
        1,
    )

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)

# Configure uma chave fixa e secreta chamada JWT_SECRET no Railway.
# Não gere uma chave nova a cada reinicialização, pois isso invalida sessões.
JWT_SECRET = os.getenv("JWT_SECRET")

if not JWT_SECRET:
    raise RuntimeError(
        "A variável JWT_SECRET não está configurada. "
        "Defina uma chave secreta fixa nas variáveis do Railway."
    )

TOKEN_HOURS = 12





class Base(DeclarativeBase):
    pass


class Operation(Base):
    __tablename__ = "operations"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(
        String(150),
        unique=True,
        nullable=False
    )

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
    email: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    cpf: Mapped[str] = mapped_column(String(14), unique=True)
    address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    birth_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    job_vacancy: Mapped[str] = mapped_column(String(150))

    operation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("operations.id"),
        nullable=True
    )

    operation: Mapped[Optional["Operation"]] = relationship()

    interview_date: Mapped[date] = mapped_column(Date)
    interview_time: Mapped[time] = mapped_column(Time)
    recruiter_name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(
        String(30),
        default="Agendado"
    )


STATUSES = {"Agendado", "Aprovado", "Reprovado", "Desistiu", "Não compareceu"}





class CandidateIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: Optional[str] = None
    phone: Optional[str] = None
    cpf: str = Field(min_length=1, max_length=14)
    address: Optional[str] = None
    birth_date: Optional[date] = None
    notes: Optional[str] = None
    job_vacancy: str = "Operador de Telemarketing"

    operation_id: Optional[int] = None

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


# ============================================================
# FUNÇÕES AUXILIARES
# ============================================================

def hash_password(password: str) -> str:
    salt = os.urandom(16)
    hashed = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
    )
    return f"{salt.hex()}${hashed.hex()}"


def check_password(password: str, stored: str) -> bool:
    try:
        salt_hex, hash_hex = stored.split("$", 1)
        calculated = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=2**14,
            r=8,
            p=1,
        )
        return hmac.compare_digest(calculated.hex(), hash_hex)
    except (ValueError, TypeError, AttributeError):
        return False


def public(recruiter: Recruiter) -> dict:
    return {
        "id": recruiter.id,
        "name": recruiter.name,
        "email": recruiter.email,
        "role": recruiter.role,
    }


def db():
    with SessionLocal() as session:
        yield session


# ============================================================
# ADMINISTRADOR INICIAL (OPCIONAL, VIA VARIÁVEIS DO RAILWAY)
# ============================================================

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

        # Não altera nem sobrescreve usuários já existentes.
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


# ============================================================
# AUTENTICAÇÃO JWT
# ============================================================

bearer = HTTPBearer(auto_error=False)


def current_user(
    cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    session: Session = Depends(db),
) -> Recruiter:
    if not cred:
        raise HTTPException(status_code=401, detail="Não autenticado.")

    try:
        data = jwt.decode(
            cred.credentials,
            JWT_SECRET,
            algorithms=["HS256"],
        )
        recruiter_id = int(data["sub"])
        user = session.get(Recruiter, recruiter_id)
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Sessão inválida ou expirada.",
        )

    if not user or not user.approved:
        raise HTTPException(
            status_code=401,
            detail="Sessão inválida ou expirada.",
        )

    return user


def admin_only(user: Recruiter = Depends(current_user)) -> Recruiter:
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Apenas administradores.",
        )
    return user


# ============================================================
# ROTAS
# ============================================================

api = APIRouter(prefix="/api")


@api.get("/health")
def health(session: Session = Depends(db)):
    session.execute(select(1))
    return {"ok": True}


# ------------------------------------------------------------
# CADASTRO
# ------------------------------------------------------------

@api.post("/auth/register", status_code=201)
def register(data: RegisterIn, session: Session = Depends(db)):
    email = data.email.strip().lower()

    existing = session.scalar(
        select(Recruiter).where(Recruiter.email == email)
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="E-mail já cadastrado.",
        )

    recruiter = Recruiter(
        name=data.name.strip(),
        email=email,
        password_hash=hash_password(data.password),
    )

    session.add(recruiter)
    session.commit()

    return {
        "message": "Cadastro enviado. Aguarde a aprovação de um administrador."
    }


# ------------------------------------------------------------
# LOGIN SEM AUTENTICAÇÃO DE DOIS FATORES
# ------------------------------------------------------------

@api.post("/auth/login")
def login(data: LoginIn, session: Session = Depends(db)):
    email = data.email.strip().lower()

    user = session.scalar(
        select(Recruiter).where(Recruiter.email == email)
    )

    if not user or not check_password(data.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="E-mail ou senha inválidos.",
        )

    if not user.approved:
        raise HTTPException(
            status_code=403,
            detail="Seu cadastro ainda aguarda aprovação.",
        )

    expiration = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)

    token = jwt.encode(
        {
            "sub": str(user.id),
            "exp": expiration,
        },
        JWT_SECRET,
        algorithm="HS256",
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": public(user),
    }


# ------------------------------------------------------------
# ADMINISTRAÇÃO DE USUÁRIOS
# ------------------------------------------------------------

@api.get("/auth/pending")
def pending(
    _: Recruiter = Depends(admin_only),
    session: Session = Depends(db),
):
    rows = session.scalars(
        select(Recruiter)
        .where(Recruiter.approved == False)  # noqa: E712
        .order_by(Recruiter.id)
    ).all()

    return [public(recruiter) for recruiter in rows]


@api.patch("/auth/{rid}/approve")
def approve(
    rid: int,
    _: Recruiter = Depends(admin_only),
    session: Session = Depends(db),
):
    recruiter = session.get(Recruiter, rid)

    if not recruiter:
        raise HTTPException(
            status_code=404,
            detail="Cadastro não encontrado.",
        )

    recruiter.approved = True
    session.commit()

    return public(recruiter)


@api.get("/recruiters")
def recruiters(
    _: Recruiter = Depends(current_user),
    session: Session = Depends(db),
):
    rows = session.scalars(
        select(Recruiter)
        .where(Recruiter.approved == True)  # noqa: E712
        .order_by(Recruiter.name)
    ).all()

    return [
        {"id": recruiter.id, "name": recruiter.name}
        for recruiter in rows
    ]


@api.get("/operations")
def operations(
    _: Recruiter = Depends(current_user),
    session: Session = Depends(db),
):
    rows = session.scalars(
        select(Operation).order_by(Operation.name)
    ).all()

    return [
        {"id": operation.id, "name": operation.name}
        for operation in rows
    ]


# ------------------------------------------------------------
# CANDIDATOS
# ------------------------------------------------------------

def check_status(status: str):
    if status not in STATUSES:
        raise HTTPException(
            status_code=422,
            detail="Status inválido.",
        )


@api.get("/candidates", response_model=list[CandidateOut])
def list_candidates(
    _: Recruiter = Depends(current_user),
    session: Session = Depends(db),
):
    return session.scalars(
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
    candidate: CandidateIn,
    _: Recruiter = Depends(current_user),
    session: Session = Depends(db),
):
    check_status(candidate.status)

    existing = session.scalar(
        select(Candidate).where(Candidate.cpf == candidate.cpf)
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="CPF já cadastrado.",
        )

    new_candidate = Candidate(**candidate.model_dump())
    session.add(new_candidate)
    session.commit()
    session.refresh(new_candidate)

    return new_candidate


@api.patch(
    "/candidates/{cid}",
    response_model=CandidateOut,
)
def update_candidate(
    cid: int,
    candidate: CandidateIn,
    _: Recruiter = Depends(current_user),
    session: Session = Depends(db),
):
    check_status(candidate.status)

    existing_candidate = session.get(Candidate, cid)

    if not existing_candidate:
        raise HTTPException(
            status_code=404,
            detail="Candidato não encontrado.",
        )

    duplicate = session.scalar(
        select(Candidate).where(
            Candidate.cpf == candidate.cpf,
            Candidate.id != cid,
        )
    )

    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="CPF já cadastrado.",
        )

    for key, value in candidate.model_dump().items():
        setattr(existing_candidate, key, value)

    session.commit()
    session.refresh(existing_candidate)

    return existing_candidate


@api.delete("/candidates/{cid}", status_code=204)
def delete_candidate(
    cid: int,
    _: Recruiter = Depends(current_user),
    session: Session = Depends(db),
):
    candidate = session.get(Candidate, cid)

    if not candidate:
        raise HTTPException(
            status_code=404,
            detail="Candidato não encontrado.",
        )

    session.delete(candidate)
    session.commit()


# ============================================================
# APLICAÇÃO FASTAPI
# ============================================================

app = FastAPI(title="Plataforma de Recrutamento")
app.include_router(api)
app.mount("/", StaticFiles(directory="static", html=True), name="static")
