from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import db

api = APIRouter()


@api.get("/health")
def health(s: Session = Depends(db)):
    s.execute(select(1))
    return {"ok": True}
