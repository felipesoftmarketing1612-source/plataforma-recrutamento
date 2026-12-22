import hashlib, hmac, logging, os, secrets
from datetime import date, time, datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlsplit

import jwt
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, String, Text, Time, create_engine, delete, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

import google_oauth

url = os.getenv("DATABASE_URL", "postgresql://app:app@localhost:5432/recrutamento")
url = url.replace("postgres://", "postgresql://", 1).replace("postgresql://", "postgresql+psycopg://", 1)
engine = create_engine(url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine)

# Defina SESSION_SECRET em produção (JWT_SECRET é aceito como alternativa).
SESSION_SECRET = os.getenv("SESSION_SECRET") or os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
SESSION_HOURS = 12
SESSION_COOKIE = "session"
OAUTH_COOKIE = "oauth_flow"
# Só desligue para testar em http:// fora de localhost.
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "true").lower() != "false"
log = logging.getLogger("uvicorn.error")


class Base(DeclarativeBase):
    pass


class Recruiter(Base):
    __tablename__ = "recruiters"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200), unique=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20), default="recruiter")
    approved: Mapped[bool] = mapped_column(Boolean, default=False)


class UserSession(Base):
    __tablename__ = "user_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)  # o token em si nunca é gravado
    recruiter_id: Mapped[int] = mapped_column(ForeignKey("recruiters.id", ondelete="CASCADE"))
    method: Mapped[str] = mapped_column(String(10))  # "password" ou "google"
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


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


STATUSES = {"Agendado", "Aprovado", "Reprovado", "Desistiu", "Não compareceu", "Banco de Talentos"}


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


def google_allowed(email: str) -> bool:
    """Contas Google liberadas: ALLOWED_EMAILS (separados por vírgula) e o ADMIN_EMAIL."""
    listed = f"{os.getenv('ALLOWED_EMAILS', '')},{os.getenv('ADMIN_EMAIL', '')}"
    allowed = {e.strip().lower() for e in listed.replace(";", ",").split(",") if e.strip()}
    return email.strip().lower() in allowed


def token_hash(token: str) -> str:
    return hmac.new(SESSION_SECRET.encode(), token.encode(), hashlib.sha256).hexdigest()


def end_session(request: Request, s: Session):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        s.execute(delete(UserSession).where(UserSession.token_hash == token_hash(token)))


def start_session(request: Request, response: Response, s: Session, user: Recruiter, method: str):
    end_session(request, s)  # renova o identificador a cada autenticação
    s.execute(delete(UserSession).where(UserSession.expires_at < datetime.now(timezone.utc)))
    token = secrets.token_urlsafe(32)
    s.add(UserSession(token_hash=token_hash(token), recruiter_id=user.id, method=method,
                      expires_at=datetime.now(timezone.utc) + timedelta(hours=SESSION_HOURS)))
    s.commit()
    response.set_cookie(SESSION_COOKIE, token, max_age=SESSION_HOURS * 3600, path="/",
                        httponly=True, secure=COOKIE_SECURE, samesite="lax")


def session_user(request: Request, s: Session) -> Optional[Recruiter]:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    row = s.get(UserSession, token_hash(token))
    if not row or row.expires_at <= datetime.now(timezone.utc):
        return None
    user = s.get(Recruiter, row.recruiter_id)
    if not user or not user.approved:
        return None
    if row.method == "google" and not google_allowed(user.email):
        return None
    return user


def current_user(request: Request, s: Session = Depends(db)) -> Recruiter:
    user = session_user(request, s)
    if not user:
        raise HTTPException(401, "Não autenticado ou sessão expirada.")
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


@api.post("/auth/register", status_code=201)
def register(d: RegisterIn, s: Session = Depends(db)):
    email = d.email.strip().lower()
    if s.scalar(select(Recruiter).where(Recruiter.email == email)):
        raise HTTPException(409, "E-mail já cadastrado.")
    s.add(Recruiter(name=d.name.strip(), email=email, password_hash=hash_password(d.password)))
    s.commit()
    return {"message": "Cadastro enviado. Aguarde a aprovação de um administrador."}


@api.post("/auth/login")
def login(d: LoginIn, request: Request, response: Response, s: Session = Depends(db)):
    u = s.scalar(select(Recruiter).where(Recruiter.email == d.email.strip().lower()))
    if not u or not check_password(d.password, u.password_hash):
        raise HTTPException(401, "E-mail ou senha inválidos.")
    if not u.approved:
        raise HTTPException(403, "Seu cadastro ainda aguarda aprovação.")
    start_session(request, response, s, u, "password")
    return {"recruiter": public(u)}


@api.get("/auth/me")
def me(u: Recruiter = Depends(current_user)):
    return public(u)


@api.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, s: Session = Depends(db)):
    end_session(request, s)
    s.commit()
    response.delete_cookie(SESSION_COOKIE, path="/", httponly=True, secure=COOKIE_SECURE, samesite="lax")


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


@api.get("/recruiters")
def recruiters(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    rows = s.scalars(select(Recruiter).where(Recruiter.approved == True).order_by(Recruiter.name)).all()  # noqa: E712
    return [{"id": r.id, "name": r.name} for r in rows]


def check_status(status: str):
    if status not in STATUSES:
        raise HTTPException(422, "Status inválido.")


@api.get("/candidates", response_model=list[CandidateOut])
def list_candidates(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    return s.scalars(select(Candidate).order_by(Candidate.interview_date.desc(), Candidate.interview_time)).all()


@api.post("/candidates", response_model=CandidateOut, status_code=201)
def create_candidate(c: CandidateIn, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    check_status(c.status)
    if s.scalar(select(Candidate).where(Candidate.cpf == c.cpf)):
        raise HTTPException(409, "CPF já cadastrado.")
    o = Candidate(**c.model_dump())
    s.add(o)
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
    for k, v in c.model_dump().items():
        setattr(o, k, v)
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


oauth = APIRouter(prefix="/auth/google")


def login_error(code: str) -> RedirectResponse:
    response = RedirectResponse(f"/login.html?erro={code}", 302)
    response.delete_cookie(OAUTH_COOKIE, path="/auth/google")
    return response


@oauth.get("/login")
def google_login():
    if not google_oauth.config():
        return login_error("config")
    url, flow = google_oauth.authorization_request()
    flow["exp"] = datetime.now(timezone.utc) + timedelta(minutes=10)
    response = RedirectResponse(url, 302)
    response.set_cookie(OAUTH_COOKIE, jwt.encode(flow, SESSION_SECRET, algorithm="HS256"), max_age=600,
                        path="/auth/google", httponly=True, secure=COOKIE_SECURE, samesite="lax")
    return response


@oauth.get("/callback")
def google_callback(request: Request, code: str = "", state: str = "", error: str = "",
                    s: Session = Depends(db)):
    if not google_oauth.config():
        return login_error("config")
    try:
        flow = jwt.decode(request.cookies.get(OAUTH_COOKIE, ""), SESSION_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        return login_error("expirado")
    if not secrets.compare_digest(state.encode(), flow["state"].encode()):
        return login_error("expirado")
    if error or not code:
        return login_error("cancelado")
    try:
        claims = google_oauth.identity(code, flow)
    except Exception as exc:
        log.warning("Falha no login com Google: %s", type(exc).__name__)
        return login_error("falha")

    email = claims["email"].strip().lower()
    if not google_allowed(email):
        return login_error("nao_autorizado")
    user = s.scalar(select(Recruiter).where(Recruiter.email == email))
    if not user or not user.approved:
        if not user:
            user = Recruiter(email=email, name=(claims.get("name") or email.split("@")[0])[:120])
            s.add(user)
        # Descarta a senha de um cadastro nunca aprovado: quem o criou pode não ser o dono do e-mail.
        user.password_hash = "google"
        user.approved = True
        s.commit()

    response = RedirectResponse("/index.html", 302)
    response.delete_cookie(OAUTH_COOKIE, path="/auth/google")
    start_session(request, response, s, user, "google")
    return response


class ProtectedStatic(StaticFiles):
    """Só a tela de login e o favicon são públicos; o restante exige sessão válida."""
    PUBLIC = {"login.html", "favicon.ico"}

    async def get_response(self, path, scope):
        if path in self.PUBLIC:
            return await super().get_response(path, scope)
        with SessionLocal() as s:
            if not session_user(Request(scope), s):
                return RedirectResponse("/login.html", 302, headers={"Cache-Control": "no-store"})
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-store"
        return response


app = FastAPI(title="Plataforma de Recrutamento", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def same_origin(request: Request, call_next):
    """Proteção CSRF das APIs: escritas vindas de outra origem são recusadas."""
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin \
            and urlsplit(origin).netloc != request.headers.get("host"):
        return JSONResponse({"detail": "Origem não permitida."}, 403)
    return await call_next(request)


app.include_router(api)
app.include_router(oauth)
app.mount("/", ProtectedStatic(directory="static", html=True), name="static")
