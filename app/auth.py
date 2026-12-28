import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy import select

from app.config import JWT_SECRET, TOKEN_HOURS
from app.database import SessionLocal
from app.models import Recruiter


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


def seed_admin():
    email, password = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
    if not email or not password:
        return
    with SessionLocal() as s:
        if not s.scalar(select(Recruiter).where(Recruiter.email == email.lower())):
            s.add(Recruiter(name=os.getenv("ADMIN_NAME", "Administrador"), email=email.lower(),
                            password_hash=hash_password(password), role="admin", approved=True))
            s.commit()
