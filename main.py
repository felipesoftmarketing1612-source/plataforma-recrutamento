import os
from datetime import date, time
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import create_engine, String, Date, Time, Text, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker, Session

url = os.getenv("DATABASE_URL", "postgresql://app:app@localhost:5432/recrutamento")
url = url.replace("postgres://", "postgresql://", 1).replace("postgresql://", "postgresql+psycopg://", 1)
engine = create_engine(url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine)

class Base(DeclarativeBase): pass

class Candidato(Base):
    __tablename__ = "candidatos"
    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(200))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    telefone: Mapped[Optional[str]] = mapped_column(String(30))
    cpf: Mapped[str] = mapped_column(String(14), unique=True)
    endereco: Mapped[Optional[str]] = mapped_column(String(300))
    nascimento: Mapped[Optional[date]] = mapped_column(Date)
    observacoes: Mapped[Optional[str]] = mapped_column(Text)
    data: Mapped[date] = mapped_column(Date)
    horario: Mapped[time] = mapped_column(Time)
    recrutador: Mapped[str] = mapped_column(String(100))
    vaga: Mapped[Optional[str]] = mapped_column(String(150))
    status: Mapped[str] = mapped_column(String(30), default="Agendado")

class CandidatoIn(BaseModel):
    nome: str
    email: Optional[str] = None
    telefone: Optional[str] = None
    cpf: str
    endereco: Optional[str] = None
    nascimento: Optional[date] = None
    observacoes: Optional[str] = None
    data: date
    horario: time
    recrutador: str
    vaga: Optional[str] = None
    status: str = "Agendado"

class CandidatoOut(CandidatoIn):
    id: int
    model_config = {"from_attributes": True}

Base.metadata.create_all(engine)
app = FastAPI(title="Plataforma de Recrutamento")

def db():
    with SessionLocal() as s:
        yield s

@app.get("/api/health")
def health(s: Session = Depends(db)):
    s.execute(select(1)); return {"ok": True}

@app.get("/api/candidatos", response_model=list[CandidatoOut])
def listar(status: Optional[str] = None, recrutador: Optional[str] = None,
           inicio: Optional[date] = None, fim: Optional[date] = None, s: Session = Depends(db)):
    q = select(Candidato).order_by(Candidato.data.desc(), Candidato.horario)
    if status: q = q.where(Candidato.status == status)
    if recrutador: q = q.where(Candidato.recrutador == recrutador)
    if inicio: q = q.where(Candidato.data >= inicio)
    if fim: q = q.where(Candidato.data <= fim)
    return s.scalars(q).all()

@app.post("/api/candidatos", response_model=CandidatoOut, status_code=201)
def criar(c: CandidatoIn, s: Session = Depends(db)):
    if s.scalar(select(Candidato).where(Candidato.cpf == c.cpf)):
        raise HTTPException(409, "CPF já cadastrado")
    o = Candidato(**c.model_dump()); s.add(o); s.commit(); s.refresh(o); return o

@app.put("/api/candidatos/{id}", response_model=CandidatoOut)
def atualizar(id: int, c: CandidatoIn, s: Session = Depends(db)):
    o = s.get(Candidato, id)
    if not o: raise HTTPException(404)
    for k, v in c.model_dump().items(): setattr(o, k, v)
    s.commit(); s.refresh(o); return o

@app.delete("/api/candidatos/{id}", status_code=204)
def remover(id: int, s: Session = Depends(db)):
    o = s.get(Candidato, id)
    if not o: raise HTTPException(404)
    s.delete(o); s.commit()

app.mount("/", StaticFiles(directory="static", html=True), name="static")
