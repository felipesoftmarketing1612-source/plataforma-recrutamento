from fastapi import APIRouter, FastAPI
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.auth import seed_admin
from app.config import STATIC_DIR
from app.database import Base, engine
from app.routers import auth, candidates, followups, health, operation_vacancies, pages, snypto

Base.metadata.create_all(engine)
with engine.begin() as connection:
    if connection.dialect.name == "postgresql":
        connection.execute(
            text("ALTER TABLE candidates ADD COLUMN IF NOT EXISTS rejection_reason TEXT")
        )
    else:
        candidate_columns = {column["name"] for column in inspect(connection).get_columns("candidates")}
        if "rejection_reason" not in candidate_columns:
            connection.execute(text("ALTER TABLE candidates ADD COLUMN rejection_reason TEXT"))
seed_admin()

app = FastAPI(title="Plataforma de Recrutamento")
api = APIRouter(prefix="/api")
api.include_router(auth.api)
api.include_router(candidates.api)
api.include_router(followups.api)
api.include_router(operation_vacancies.api)
api.include_router(health.api)
api.include_router(snypto.api)
app.include_router(api)
app.include_router(health.api)
app.include_router(pages.api)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
