import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://app:app@localhost:5432/recrutamento")
DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1).replace(
    "postgresql://", "postgresql+psycopg://", 1
)
JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_urlsafe(32)  # Set JWT_SECRET in production.
TOKEN_HOURS = 12
