from typing import Any, Literal, Optional

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from starlette.concurrency import run_in_threadpool

from app.config import (
    SYNYPTO_ACCOUNT_ID,
    SYNYPTO_API_ACCESS_TOKEN,
    SYNYPTO_BASE_URL,
    SYNYPTO_INBOX_ID,
)
from app.dependencies import current_user
from app.models import Recruiter


api = APIRouter()
MAX_ATTACHMENTS = 5
MAX_UPLOAD_BYTES = 10 * 1024 * 1024


def _account_path() -> str:
    if not all((SYNYPTO_API_ACCESS_TOKEN, SYNYPTO_ACCOUNT_ID, SYNYPTO_INBOX_ID)):
        raise HTTPException(
            503,
            "Integração Snypto não configurada. Defina SYNYPTO_API_ACCESS_TOKEN, "
            "SYNYPTO_ACCOUNT_ID e SYNYPTO_INBOX_ID no ambiente.",
        )
    if not SYNYPTO_ACCOUNT_ID.isdigit() or not SYNYPTO_INBOX_ID.isdigit():
        raise HTTPException(503, "SYNYPTO_ACCOUNT_ID e SYNYPTO_INBOX_ID devem ser numéricos.")
    return f"/api/v1/accounts/{SYNYPTO_ACCOUNT_ID}"


def _request(
    method: str,
    path: str,
    *,
    params: Optional[dict[str, Any]] = None,
    json: Optional[dict[str, Any]] = None,
    data: Optional[dict[str, str]] = None,
    files: Optional[list[tuple[str, tuple[str, bytes, str]]]] = None,
) -> Any:
    try:
        response = httpx.request(
            method,
            f"{SYNYPTO_BASE_URL}{path}",
            headers={"api_access_token": SYNYPTO_API_ACCESS_TOKEN},
            params=params,
            json=json,
            data=data,
            files=files,
            timeout=20,
        )
    except httpx.TimeoutException as exc:
        raise HTTPException(504, "A API Snypto demorou para responder.") from exc
    except httpx.RequestError as exc:
        raise HTTPException(502, "Não foi possível conectar à API Snypto.") from exc

    if not response.is_success:
        raise HTTPException(502, f"A API Snypto retornou erro (HTTP {response.status_code}).")
    try:
        return response.json()
    except ValueError as exc:
        raise HTTPException(502, "A API Snypto retornou uma resposta inválida.") from exc


def _unwrap_list(payload: Any) -> list[dict[str, Any]]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        data = payload.get("data")
        if isinstance(data, dict):
            payload = data
        if isinstance(payload, dict):
            for key in ("payload", "items"):
                if isinstance(payload.get(key), list):
                    return payload[key]
            if isinstance(payload.get("data"), list):
                return payload["data"]
    raise HTTPException(502, "A API Snypto retornou uma lista em formato inesperado.")


def _conversation_summary(conversation: dict[str, Any]) -> dict[str, Any]:
    meta = conversation.get("meta") or {}
    contact = meta.get("sender") or meta.get("contact") or conversation.get("contact") or {}
    messages = conversation.get("messages") or []
    last_message = (
        messages[-1]
        if messages
        else conversation.get("last_non_activity_message")
        or conversation.get("last_message")
        or {}
    )
    return {
        "id": conversation.get("id"),
        "status": conversation.get("status", "open"),
        "inbox_name": (conversation.get("inbox") or {}).get("name", "Snypto"),
        "contact": {
            "name": contact.get("name") or contact.get("available_name") or "Contato",
            "email": contact.get("email"),
            "phone": contact.get("phone_number"),
            "identifier": contact.get("identifier"),
            "avatar": contact.get("thumbnail") or contact.get("avatar_url"),
        },
        "last_message": last_message.get("content") or "",
        "last_activity_at": conversation.get("last_activity_at") or last_message.get("created_at"),
        "unread_count": conversation.get("unread_count", 0),
    }


def _message_out(message: dict[str, Any]) -> dict[str, Any]:
    sender = message.get("sender") or {}
    message_type = message.get("message_type")
    return {
        "id": message.get("id"),
        "type": "incoming" if message_type == 0 or message_type == "incoming" else "outgoing",
        "sender": sender.get("name") or sender.get("available_name") or "",
        "content": message.get("content") or "",
        "created_at": message.get("created_at"),
        "attachments": [
            {
                "name": attachment.get("file_name") or attachment.get("fallback_title") or "Anexo",
                "url": attachment.get("data_url"),
                "thumbnail": attachment.get("thumb_url"),
                "size": attachment.get("file_size"),
                "type": attachment.get("file_type"),
            }
            for attachment in message.get("attachments", [])
        ],
    }


@api.get("/snypto/inbox")
def get_inbox(_: Recruiter = Depends(current_user)):
    account_path = _account_path()
    inbox = _request("GET", f"{account_path}/inboxes/{SYNYPTO_INBOX_ID}")
    return {"name": inbox.get("name", "Caixa Snypto"), "channel_type": inbox.get("channel_type")}


@api.get("/snypto/conversations")
def get_conversations(
    status: Literal["all", "open", "resolved", "pending", "snoozed"] = Query("all"),
    q: str = Query("", max_length=200),
    _: Recruiter = Depends(current_user),
):
    account_path = _account_path()
    params: dict[str, Any] = {
        "status": status,
        "inbox_id": SYNYPTO_INBOX_ID,
        "page": 1,
    }
    if q.strip():
        params["q"] = q.strip()
    response = _request("GET", f"{account_path}/conversations", params=params)
    return [_conversation_summary(item) for item in _unwrap_list(response)]


@api.get("/snypto/conversations/{conversation_id}/messages")
def get_messages(conversation_id: int, _: Recruiter = Depends(current_user)):
    account_path = _account_path()
    response = _request(
        "GET",
        f"{account_path}/conversations/{conversation_id}/messages",
    )
    return [_message_out(item) for item in _unwrap_list(response)]


@api.post("/snypto/conversations/{conversation_id}/messages")
async def send_message(
    conversation_id: int,
    content: str = Form(""),
    attachments: list[UploadFile] = File(default=[]),
    _: Recruiter = Depends(current_user),
):
    text = content.strip()
    if len(text) > 2000:
        raise HTTPException(422, "A mensagem pode ter no máximo 2.000 caracteres.")
    if len(attachments) > MAX_ATTACHMENTS:
        raise HTTPException(422, f"Envie no máximo {MAX_ATTACHMENTS} anexos por mensagem.")
    if not text and not attachments:
        raise HTTPException(422, "Escreva uma mensagem ou selecione um anexo.")

    account_path = _account_path()
    path = f"{account_path}/conversations/{conversation_id}/messages"
    if not attachments:
        return await run_in_threadpool(
            _request,
            "POST",
            path,
            json={"content": text, "message_type": "outgoing", "private": False},
        )

    files: list[tuple[str, tuple[str, bytes, str]]] = []
    total_size = 0
    for attachment in attachments:
        contents = await attachment.read(MAX_UPLOAD_BYTES - total_size + 1)
        total_size += len(contents)
        if total_size > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "O tamanho total dos anexos não pode exceder 10 MB.")
        filename = (attachment.filename or "anexo").replace("\r", "").replace("\n", "")
        files.append(
            (
                "attachments[]",
                (filename, contents, attachment.content_type or "application/octet-stream"),
            )
        )
    data = {"message_type": "outgoing", "private": "false"}
    if text:
        data["content"] = text
    return await run_in_threadpool(_request, "POST", path, data=data, files=files)
