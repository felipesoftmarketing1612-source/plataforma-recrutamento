import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
load_dotenv(BASE_DIR / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://app:app@localhost:5432/recrutamento")
DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1).replace(
    "postgresql://", "postgresql+psycopg://", 1
)
SYNYPTO_BASE_URL = os.getenv("SYNYPTO_BASE_URL", "https://app.snypto.com").rstrip("/")
SYNYPTO_API_ACCESS_TOKEN = os.getenv("SYNYPTO_API_ACCESS_TOKEN", "")
SYNYPTO_ACCOUNT_ID = os.getenv("SYNYPTO_ACCOUNT_ID", "")
SYNYPTO_INBOX_ID = os.getenv("SYNYPTO_INBOX_ID", "")
JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)
TOKEN_HOURS = 12
