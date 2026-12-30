from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import JWT_SECRET, TOKEN_HOURS, check_password, hash_password, public
from app.database import db
from app.dependencies import admin_only, current_user
from app.models import Recruiter
from app.schemas import LoginIn, ProfileUpdate, RegisterIn

api = APIRouter()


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

@api.get("/auth/profile")
def profile(user: Recruiter = Depends(current_user)):
    return {"recruiter": public(user)}


@api.post("/auth/profile")
def update_profile(d: ProfileUpdate, user: Recruiter = Depends(current_user), s: Session = Depends(db)):
    name = d.name.strip()
    email = d.email.strip().lower()
    if not name or not email:
        raise HTTPException(422, "Nome e e-mail são obrigatórios.")
    if s.scalar(select(Recruiter).where(Recruiter.email == email, Recruiter.id != user.id)):
        raise HTTPException(409, "E-mail já cadastrado.")

    user.name = name
    user.email = email
    if d.password is not None:
        user.password_hash = hash_password(d.password)
    s.commit()
    return {"message": "Perfil atualizado com sucesso.", "recruiter": public(user)}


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
