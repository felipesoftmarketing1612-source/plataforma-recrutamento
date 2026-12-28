import hashlib, hmac, os, secrets
from datetime import date, time, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import jwt
from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Boolean, Date, ForeignKey, String, Text, Time, UniqueConstraint, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

from operations import OPERATIONS

url = os.getenv("DATABASE_URL", "postgresql://app:app@localhost:5432/recrutamento")
url = url.replace("postgres://", "postgresql://", 1).replace("postgresql://", "postgresql+psycopg://", 1)
engine = create_engine(url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine)

JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)  # defina JWT_SECRET em produção
TOKEN_HOURS = 12


class Base(DeclarativeBase):
    pass


#TABELAS BANCO DE DADOS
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
    operation_assignments: Mapped[list["CandidateOperation"]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )
    followups: Mapped[list["CandidateFollowUp"]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )

    @property
    def operations(self) -> list[str]:
        assigned = {assignment.operation for assignment in self.operation_assignments}
        return [operation for operation in OPERATIONS if operation in assigned]


class CandidateOperation(Base):
    __tablename__ = "candidate_operations"
    candidate_id: Mapped[int] = mapped_column(
        ForeignKey("candidates.id", ondelete="CASCADE"), primary_key=True
    )
    operation: Mapped[str] = mapped_column(String(120), primary_key=True)
    candidate: Mapped[Candidate] = relationship(back_populates="operation_assignments")


class CandidateFollowUp(Base):
    __tablename__ = "candidate_followups"
    __table_args__ = (
        UniqueConstraint("candidate_id", "operation", name="uq_followup_candidate_operation"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    candidate_id: Mapped[int] = mapped_column(
        ForeignKey("candidates.id", ondelete="CASCADE"), index=True
    )
    operation: Mapped[str] = mapped_column(String(120))
    admission_date: Mapped[Optional[date]] = mapped_column(Date)
    integration_date: Mapped[Optional[date]] = mapped_column(Date)
    training_start_date: Mapped[Optional[date]] = mapped_column(Date)
    training_end_date: Mapped[Optional[date]] = mapped_column(Date)
    withdrawal_stage: Mapped[Optional[str]] = mapped_column(String(30))
    withdrawal_date: Mapped[Optional[date]] = mapped_column(Date)
    candidate: Mapped[Candidate] = relationship(back_populates="followups")


STATUSES = {"Agendado", "Aprovado", "Reprovado", "Desistiu", "Declinou", "Não compareceu", "Banco de Talentos"}
TALENT_BANK_STATUSES = {"Banco de Talentos", "Reprovado", "Desistiu", "Não compareceu"}
WITHDRAWAL_STAGES = {"Admissão", "Integração", "Treinamento"}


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
    operations: Optional[list[str]] = None

    @field_validator("operations")
    @classmethod
    def validate_operations(cls, value: Optional[list[str]]) -> Optional[list[str]]:
        if value is not None and any(operation not in OPERATIONS for operation in value):
            raise ValueError("Operação inválida.")
        if value is not None and len(value) != len(set(value)):
            raise ValueError("Não é permitido repetir uma operação.")
        return value


class CandidateOut(CandidateIn):
    id: int
    operations: list[str] = Field(default_factory=list)
    model_config = {"from_attributes": True}


class CandidateFollowUpUpdate(BaseModel):
    admission_date: Optional[date] = None
    integration_date: Optional[date] = None
    training_start_date: Optional[date] = None
    training_end_date: Optional[date] = None
    withdrawal_stage: Optional[str] = None
    withdrawal_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_followup_dates(self) -> "CandidateFollowUpUpdate":
        if self.withdrawal_stage not in WITHDRAWAL_STAGES and self.withdrawal_stage is not None:
            raise ValueError("Etapa de desistência inválida.")
        if (self.withdrawal_stage is None) != (self.withdrawal_date is None):
            raise ValueError("Informe a etapa e a data da desistência, ou deixe os dois campos vazios.")
        if (
            self.training_start_date
            and self.training_end_date
            and self.training_start_date > self.training_end_date
        ):
            raise ValueError("O fim do treinamento não pode ser anterior ao início.")
        return self


class CandidateFollowUpOut(BaseModel):
    id: int
    candidate_id: int
    candidate_name: str
    cpf: str
    job_vacancy: str
    recruiter_name: str
    candidate_status: str
    operation: str
    admission_date: Optional[date]
    integration_date: Optional[date]
    training_start_date: Optional[date]
    training_end_date: Optional[date]
    withdrawal_stage: Optional[str]
    withdrawal_date: Optional[date]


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


#validaçao email admin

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


api = APIRouter(prefix="/api")


@api.get("/health")
def health(s: Session = Depends(db)):
    s.execute(select(1))
    return {"ok": True}

#end points auth -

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
    u = s.scalar(select(Recruiter).where(Recruiter.email == d.email.strip().lower()))
    if not u or not check_password(d.password, u.password_hash):
        raise HTTPException(401, "E-mail ou senha inválidos.")
    if not u.approved:
        raise HTTPException(403, "Seu cadastro ainda aguarda aprovação.")
    exp = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)
    token = jwt.encode({"sub": str(u.id), "exp": exp}, JWT_SECRET, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer", "recruiter": public(u)}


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


@api.delete("/auth/{rid}/pending", status_code=204)
def reject_pending_recruiter(
    rid: int, _: Recruiter = Depends(admin_only), s: Session = Depends(db)
):
    recruiter = s.get(Recruiter, rid)
    if not recruiter:
        raise HTTPException(404, "Cadastro não encontrado.")
    if recruiter.approved:
        raise HTTPException(409, "Não é possível recusar uma conta já aprovada.")
    s.delete(recruiter)
    s.commit()


#end points candidatos e acompanhamento

@api.get("/recruiters")
def recruiters(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    rows = s.scalars(select(Recruiter).where(Recruiter.approved == True).order_by(Recruiter.name)).all()  # noqa: E712
    return [{"id": r.id, "name": r.name} for r in rows]


@api.get("/operations")
def list_operations(_: Recruiter = Depends(current_user)):
    return OPERATIONS


def check_status(status: str):
    if status not in STATUSES:
        raise HTTPException(422, "Status inválido.")


def ensure_candidate_followups(s: Session, candidate: Candidate) -> None:
    if candidate.status != "Aprovado":
        return
    existing_operations = set(
        s.scalars(
            select(CandidateFollowUp.operation).where(
                CandidateFollowUp.candidate_id == candidate.id
            )
        ).all()
    )
    s.add_all(
        CandidateFollowUp(candidate_id=candidate.id, operation=assignment.operation)
        for assignment in candidate.operation_assignments
        if assignment.operation not in existing_operations
    )


def ensure_approved_candidate_followups(s: Session) -> None:
    approved_assignments = set(
        s.execute(
            select(CandidateOperation.candidate_id, CandidateOperation.operation)
            .join(Candidate, Candidate.id == CandidateOperation.candidate_id)
            .where(Candidate.status == "Aprovado")
        ).tuples().all()
    )
    existing_assignments = set(
        s.execute(
            select(CandidateFollowUp.candidate_id, CandidateFollowUp.operation)
        ).tuples().all()
    )
    missing = approved_assignments - existing_assignments
    if missing:
        s.add_all(
            CandidateFollowUp(candidate_id=candidate_id, operation=operation)
            for candidate_id, operation in missing
        )
        s.commit()


def candidate_followup_out(followup: CandidateFollowUp, candidate: Candidate) -> dict:
    return {
        "id": followup.id,
        "candidate_id": candidate.id,
        "candidate_name": candidate.name,
        "cpf": candidate.cpf,
        "job_vacancy": candidate.job_vacancy,
        "recruiter_name": candidate.recruiter_name,
        "candidate_status": candidate.status,
        "operation": followup.operation,
        "admission_date": followup.admission_date,
        "integration_date": followup.integration_date,
        "training_start_date": followup.training_start_date,
        "training_end_date": followup.training_end_date,
        "withdrawal_stage": followup.withdrawal_stage,
        "withdrawal_date": followup.withdrawal_date,
    }


@api.get("/candidates", response_model=list[CandidateOut])
def list_candidates(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    return s.scalars(select(Candidate).order_by(Candidate.interview_date.desc(), Candidate.interview_time)).all()


@api.get("/candidate-followups", response_model=list[CandidateFollowUpOut])
def list_candidate_followups(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    ensure_approved_candidate_followups(s)
    rows = s.execute(
        select(CandidateFollowUp, Candidate)
        .join(Candidate, Candidate.id == CandidateFollowUp.candidate_id)
        .join(
            CandidateOperation,
            (CandidateOperation.candidate_id == CandidateFollowUp.candidate_id)
            & (CandidateOperation.operation == CandidateFollowUp.operation),
        )
        .where(Candidate.status.in_(("Aprovado", "Desistiu")))
        .order_by(Candidate.name, CandidateFollowUp.operation)
    ).all()
    return [candidate_followup_out(followup, candidate) for followup, candidate in rows]


@api.put("/candidate-followups/{followup_id}", response_model=CandidateFollowUpOut)
def update_candidate_followup(
    followup_id: int,
    data: CandidateFollowUpUpdate,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    followup = s.get(CandidateFollowUp, followup_id)
    if not followup:
        raise HTTPException(404, "Acompanhamento não encontrado.")
    candidate = s.get(Candidate, followup.candidate_id)
    if not candidate:
        raise HTTPException(404, "Candidato não encontrado.")
    previous_withdrawal_stage = followup.withdrawal_stage
    for key, value in data.model_dump().items():
        setattr(followup, key, value)
    if data.withdrawal_stage is not None:
        candidate.status = "Desistiu"
    elif previous_withdrawal_stage is not None and candidate.status == "Desistiu":
        candidate.status = "Aprovado"
    s.commit()
    s.refresh(followup)
    return candidate_followup_out(followup, candidate)


@api.post("/candidates", response_model=CandidateOut, status_code=201)
def create_candidate(c: CandidateIn, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    check_status(c.status)
    if s.scalar(select(Candidate).where(Candidate.cpf == c.cpf)):
        raise HTTPException(409, "CPF já cadastrado.")
    data = c.model_dump(exclude={"operations"})
    if c.operations and c.status in TALENT_BANK_STATUSES:
        data["status"] = "Aprovado"
    o = Candidate(**data)
    o.operation_assignments = [
        CandidateOperation(operation=operation) for operation in c.operations or []
    ]
    s.add(o)
    s.flush()
    ensure_candidate_followups(s, o)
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
    assigned_operations = {assignment.operation for assignment in o.operation_assignments}
    for k, v in c.model_dump(exclude={"operations"}).items():
        setattr(o, k, v)
    if c.operations is not None:
        desired_operations = set(c.operations)
        o.operation_assignments = [
            assignment
            for assignment in o.operation_assignments
            if assignment.operation in desired_operations
        ]
        existing_operations = {assignment.operation for assignment in o.operation_assignments}
        o.operation_assignments.extend(
            CandidateOperation(operation=operation)
            for operation in desired_operations - existing_operations
        )
        if desired_operations - assigned_operations and o.status in TALENT_BANK_STATUSES:
            o.status = "Aprovado"
    ensure_candidate_followups(s, o)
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
STATIC_DIR = Path(__file__).resolve().parent / "static"

# end points front end

@app.get("/", include_in_schema=False)
def home_page():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/login", include_in_schema=False)
def login_page():
    return FileResponse(STATIC_DIR / "login.html")


@app.get("/login.html", include_in_schema=False)
def legacy_login_page():
    return RedirectResponse("/login", status_code=308)


@app.get("/acompanhamento", include_in_schema=False)
def followups_page():
    return FileResponse(STATIC_DIR / "acompanhamento.html")


@app.get("/banco-de-talentos", include_in_schema=False)
def talent_bank_page():
    return FileResponse(STATIC_DIR / "banco-de-talentos.html")


@app.get("/operacoes", include_in_schema=False)
def operations_page():
    return FileResponse(STATIC_DIR / "operations.html")


@app.get("/manual", include_in_schema=False)
def manual_page():
    return FileResponse(STATIC_DIR / "manual.html")


@app.get("/sac", include_in_schema=False)
def sac_page():
    return FileResponse(STATIC_DIR / "sac.html")


@app.get("/informacoes-candidatos", include_in_schema=False)
def candidate_info_page():
    return FileResponse(STATIC_DIR / "informacoes-candidatos.html")


@app.get("/ficha-validacao", include_in_schema=False)
def validation_sheet_page():
    return FileResponse(STATIC_DIR / "ficha_validacao.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
