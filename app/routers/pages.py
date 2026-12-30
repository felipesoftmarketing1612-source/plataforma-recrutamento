from fastapi import APIRouter
from fastapi.responses import FileResponse, RedirectResponse

from app.config import STATIC_DIR

api = APIRouter()


@api.get("/", include_in_schema=False)
def home_page():
    return FileResponse(STATIC_DIR / "index.html")


@api.get("/candidatos", include_in_schema=False)
def candidates_page():
    return FileResponse(STATIC_DIR / "candidatos.html")


@api.get("/agenda", include_in_schema=False)
def agenda_page():
    return FileResponse(STATIC_DIR / "agenda.html")


@api.get("/relatorios", include_in_schema=False)
def reports_page():
    return FileResponse(STATIC_DIR / "relatorios.html")


@api.get("/login", include_in_schema=False)
def login_page():
    return FileResponse(STATIC_DIR / "login.html")


@api.get("/login.html", include_in_schema=False)
def legacy_login_page():
    return RedirectResponse("/login", status_code=308)


@api.get("/acompanhamento", include_in_schema=False)
def followups_page():
    return FileResponse(STATIC_DIR / "acompanhamento.html")


@api.get("/banco-de-talentos", include_in_schema=False)
def talent_bank_page():
    return FileResponse(STATIC_DIR / "banco-de-talentos.html")


@api.get("/operacoes", include_in_schema=False)
def operations_page():
    return FileResponse(STATIC_DIR / "operations.html")


@api.get("/manual", include_in_schema=False)
def manual_page():
    return FileResponse(STATIC_DIR / "manual.html")


@api.get("/sac", include_in_schema=False)
def sac_page():
    return FileResponse(STATIC_DIR / "sac.html")


@api.get("/snypto", include_in_schema=False)
def snypto_page():
    return FileResponse(STATIC_DIR / "snypto.html")


@api.get("/informacoes-candidatos", include_in_schema=False)
def candidate_info_page():
    return FileResponse(STATIC_DIR / "informacoes-candidatos.html")


@api.get("/ficha-validacao", include_in_schema=False)
def validation_sheet_page():
    return FileResponse(STATIC_DIR / "ficha_validacao.html")

@api.get("/profile", include_in_schema=False)
def profile_page():
    return FileResponse(STATIC_DIR / "profile.html")

@api.get("/roles", include_in_schema=False)
def roles_page():
    return FileResponse(STATIC_DIR / "roles.html")

