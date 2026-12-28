from fastapi import APIRouter, FastAPI
from fastapi.staticfiles import StaticFiles

from app.auth import seed_admin
from app.config import STATIC_DIR
from app.database import Base, engine
from app.routers import auth, candidates, followups, health, operation_vacancies, pages

Base.metadata.create_all(engine)
seed_admin()

app = FastAPI(title="Plataforma de Recrutamento")
api = APIRouter(prefix="/api")
api.include_router(auth.api)
api.include_router(candidates.api)
api.include_router(followups.api)
api.include_router(operation_vacancies.api)
api.include_router(health.api)
app.include_router(api)
app.include_router(health.api)
app.include_router(pages.api)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
