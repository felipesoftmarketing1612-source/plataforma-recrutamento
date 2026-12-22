"""Fluxo OAuth 2.0 / OpenID Connect com o Google (authorization code + state + nonce + PKCE)."""
import base64, hashlib, os, secrets
from typing import Optional
from urllib.parse import urlencode

import httpx
import jwt

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = ["https://accounts.google.com", "accounts.google.com"]
jwks = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs")


def config() -> Optional[tuple[str, str, str]]:
    values = tuple(os.getenv(k, "").strip() for k in ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_CALLBACK_URL"))
    return values if all(values) else None


def authorization_request() -> tuple[str, dict]:
    """URL do Google e os valores que precisam voltar conferidos no callback."""
    client_id, _, callback = config()
    flow = {"state": secrets.token_urlsafe(32), "nonce": secrets.token_urlsafe(32),
            "verifier": secrets.token_urlsafe(64)}
    challenge = base64.urlsafe_b64encode(hashlib.sha256(flow["verifier"].encode()).digest()).rstrip(b"=").decode()
    query = {"client_id": client_id, "redirect_uri": callback, "response_type": "code",
             "scope": "openid email profile", "state": flow["state"], "nonce": flow["nonce"],
             "code_challenge": challenge, "code_challenge_method": "S256", "prompt": "select_account"}
    return f"{AUTH_URL}?{urlencode(query)}", flow


def identity(code: str, flow: dict) -> dict:
    """Troca o código pelo ID token e valida assinatura, emissor, destinatário, validade e nonce."""
    client_id, client_secret, callback = config()
    response = httpx.post(TOKEN_URL, timeout=10, data={
        "code": code, "client_id": client_id, "client_secret": client_secret, "redirect_uri": callback,
        "grant_type": "authorization_code", "code_verifier": flow["verifier"]})
    response.raise_for_status()
    token = response.json()["id_token"]
    claims = jwt.decode(token, jwks.get_signing_key_from_jwt(token).key, algorithms=["RS256"],
                        audience=client_id, issuer=ISSUERS, leeway=30,
                        options={"require": ["exp", "iat", "iss", "aud", "sub"]})
    if not secrets.compare_digest(str(claims.get("nonce", "")), flow["nonce"]):
        raise ValueError("nonce inválido")
    if claims.get("email_verified") is not True or not claims.get("email"):
        raise ValueError("e-mail não verificado")
    return claims
