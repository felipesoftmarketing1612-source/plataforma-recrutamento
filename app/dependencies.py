from typing import Optional

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth import JWT_SECRET
from app.database import db
from app.models import Recruiter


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
