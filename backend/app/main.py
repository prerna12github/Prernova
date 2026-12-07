import json
import os
from pathlib import Path
import secrets
from typing import AsyncGenerator
import uuid
import logging
import time

logger = logging.getLogger("uvicorn.error")

from fastapi import (
    FastAPI,
    Request,
    Response,
    HTTPException,
    Depends,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import (
    StreamingResponse,
    JSONResponse,
    FileResponse,
)
from fastapi.staticfiles import StaticFiles
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from limits import parse, storage, strategies
from pydantic import BaseModel, Field

from app.config import settings
from app.knowledge import (
    has_instant_answer,
    get_instant_answer,
    parse_instant_question_number,
)
from app.agent import stream_agent_response
from app.database import (
    save_message,
    get_messages,
    get_conversation_name,
    update_conversation_name,
    save_human_reply,
    open_conversation_as_admin,
    mark_conversation_resolved,
    get_admin_conversations,
)


PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

# Rate limiter setup: 20 chat messages per minute per conversation_id
memory_storage = storage.MemoryStorage()
rate_limiter = strategies.MovingWindowRateLimiter(memory_storage)
chat_rate_limit = parse("20 per minute")

MAX_MESSAGE_LENGTH = 20000
TRUNCATION_NOTE = (
    "\n\n[...message truncated as it's too long; "
    "ask the visitor to send something more concise]"
)

# Admin session serializer
ADMIN_COOKIE_NAME = "prernova_admin_session"
ADMIN_SESSION_MAX_AGE = 60 * 60 * 24 * 7  # 7 days
admin_serializer = URLSafeTimedSerializer(
    settings.session_secret,
    salt="prernova-admin-session",
)

VISITOR_COOKIE_NAME = "conversation_id"
VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365  # 1 year

DEFAULT_ALLOWED_ORIGINS = [
    "https://prernova.vercel.app",
    "https://www.prernabuilds.me",
    "https://prernabuilds.me",
    "https://prernova.fastapicloud.dev",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]

_extra_cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
ALLOWED_ORIGINS = list(dict.fromkeys([*DEFAULT_ALLOWED_ORIGINS, *_extra_cors_origins]))
ALLOWED_ORIGIN_REGEX = r"^https://prernova(-[a-zA-Z0-9-]+)?\.vercel\.app$"


app = FastAPI(
    title="Prernova API",
    description="Personal AI Digital Twin of Prerna Kumari Sharma",
    version="1.0.0",
)

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=ALLOWED_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def should_use_secure_cookie(request: Request) -> bool:
    """Use Secure + SameSite=None cookies in production or over HTTPS/cross-origin."""
    if settings.cookie_secure:
        return True
    if request.url.scheme == "https":
        return True
    forwarded_proto = request.headers.get("x-forwarded-proto", "")
    if forwarded_proto.split(",")[0].strip().lower() == "https":
        return True
    origin = request.headers.get("origin", "").strip().lower()
    if origin.startswith("https://"):
        return True
    return False


# --- Request Models ---

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=100000)
    conversation_id: str | None = None
    name: str | None = None


class LoginRequest(BaseModel):
    password: str


class AdminReplyRequest(BaseModel):
    content: str = Field(..., min_length=1)


class UpdateNameRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)


# --- Security Dependency ---

def require_admin(request: Request) -> dict:
    """Validate admin session cookie."""
    token = request.cookies.get(ADMIN_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin authentication required.",
        )
    try:
        data = admin_serializer.loads(token, max_age=ADMIN_SESSION_MAX_AGE)
        if data.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden.",
            )
        return data
    except (SignatureExpired, BadSignature):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired admin session.",
        )


def validate_or_mint_uuid(candidate: str | None) -> str:
    """Validate that candidate is a valid UUIDv4 string, or mint a new one."""
    if candidate:
        try:
            parsed = uuid.UUID(candidate, version=4)
            return str(parsed)
        except (ValueError, AttributeError):
            pass
    return str(uuid.uuid4())


# --- Health & Config Endpoints ---

@app.get("/health")
def health_check():
    return {"status": "ok", "service": "prernova"}


@app.get("/api/config")
def get_public_config():
    return {
        "owner_name": settings.owner_name,
        "model": settings.model,
    }


# --- Visitor Endpoints ---

@app.post("/api/conversations/reset")
def reset_conversation(request: Request, response: Response):
    """Generate a fresh conversation UUID and set the visitor session cookie."""
    new_cid = str(uuid.uuid4())
    is_secure = should_use_secure_cookie(request)
    response.set_cookie(
        key=VISITOR_COOKIE_NAME,
        value=new_cid,
        max_age=VISITOR_COOKIE_MAX_AGE,
        samesite="none" if is_secure else "lax",
        secure=is_secure,
        path="/",
    )
    return {"conversation_id": new_cid}


@app.get("/api/conversations/{conversation_id}")
def get_conversation_history(conversation_id: str):
    """Retrieve all messages for a visitor conversation in chronological order."""
    valid_cid = validate_or_mint_uuid(conversation_id)
    if valid_cid != conversation_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid conversation ID format.",
        )

    messages = get_messages(conversation_id)
    convo_name = None
    for m in messages:
        if m.get("conversation_name"):
            convo_name = m["conversation_name"]
            break

    return {
        "conversation_id": conversation_id,
        "conversation_name": convo_name,
        "messages": messages,
    }


@app.patch("/api/conversations/{conversation_id}/name")
def set_conversation_visitor_name(conversation_id: str, payload: UpdateNameRequest):
    """Set the visitor's name or initials on an existing conversation."""
    valid_cid = validate_or_mint_uuid(conversation_id)
    if valid_cid != conversation_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid conversation ID format.",
        )

    update_conversation_name(conversation_id, payload.name.strip())
    return {"status": "ok", "conversation_name": payload.name.strip()}


@app.post("/api/chat")
async def chat_endpoint(request: Request, payload: ChatRequest):
    """
    Main chat endpoint. Accepts a visitor message and returns an SSE stream.
    Enforces per-conversation rate limits and length limits.
    Supports instant FAQ shortcuts (Q1, Q2...) with no LLM overhead.
    """
    request_started = time.perf_counter()

    # 1. Resolve conversation_id
    raw_cid = (
        payload.conversation_id
        or request.cookies.get(VISITOR_COOKIE_NAME)
    )
    cid = validate_or_mint_uuid(raw_cid)
    is_secure = should_use_secure_cookie(request)

    # 2. Rate limit: 20 messages per minute per conversation_id
    if not rate_limiter.hit(chat_rate_limit, cid):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="You're sending messages too quickly. Please wait a moment before sending another message.",
        )

    # 3. Message length clamping
    raw_message = payload.message.strip()
    if len(raw_message) > MAX_MESSAGE_LENGTH:
        clamped_message = raw_message[:MAX_MESSAGE_LENGTH] + TRUNCATION_NOTE
    else:
        clamped_message = raw_message

    visitor_name = payload.name.strip() if payload.name else None

    db_save_started = time.perf_counter()
    # 4. Save visitor message
    save_message(
        conversation_id=cid,
        role="visitor",
        content=clamped_message,
        conversation_name=visitor_name,
        read=False,
        needs_attention=False,
    )

    logger.info(
    "[CHAT TIMING] visitor_save=%.3fs",
    time.perf_counter() - db_save_started,
)

    # 5. Check for instant FAQ answer
    if has_instant_answer(clamped_message):
        instant_answer = get_instant_answer(clamped_message)
        faq_num = parse_instant_question_number(clamped_message)

        # Save instant avatar reply
        save_message(
            conversation_id=cid,
            role="avatar",
            content=instant_answer,
            conversation_name=visitor_name,
            read=False,
            needs_attention=False,
            tool_calls=[{"tool": "instant_faq", "args": {"question_number": faq_num}}],
        )

        async def instant_generator() -> AsyncGenerator[str, None]:
            # Yield instant tag event followed by complete done event
            yield f"event: instant\ndata: {json.dumps({'content': instant_answer, 'faq': faq_num, 'conversation_id': cid})}\n\n"
            yield f"event: delta\ndata: {json.dumps(instant_answer)}\n\n"
            yield f"event: done\ndata: {json.dumps({'content': instant_answer, 'needs_attention': False, 'tool_calls': [], 'conversation_id': cid})}\n\n"

        resp = StreamingResponse(
            instant_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
        resp.set_cookie(
            key=VISITOR_COOKIE_NAME,
            value=cid,
            max_age=VISITOR_COOKIE_MAX_AGE,
            samesite="none" if is_secure else "lax",
            secure=is_secure,
            path="/",
        )
        return resp

    # 6. Stream Groq agent response
    db_history_started = time.perf_counter()
    existing_messages = get_messages(cid)
    logger.info(
        "[CHAT TIMING] history_fetch=%.3fs total_before_stream=%.3fs",
        time.perf_counter() - db_history_started,
        time.perf_counter() - request_started,
    )
    # History excludes the visitor message we just inserted at the end
    prior_history = existing_messages[:-1] if existing_messages else []

    async def sse_stream() -> AsyncGenerator[str, None]:
        final_content = ""
        final_attention = False
        final_tools = []

        try:
            async for event_dict in stream_agent_response(clamped_message, prior_history):
                event_type = event_dict["event"]
                event_data = event_dict["data"]

                if event_type == "delta":
                    final_content += event_data
                    yield f"event: delta\ndata: {json.dumps(event_data)}\n\n"
                elif event_type == "tool_call":
                    yield f"event: tool_call\ndata: {json.dumps(event_data)}\n\n"
                elif event_type == "status":
                    yield f"event: status\ndata: {json.dumps(event_data)}\n\n"
                elif event_type == "done":
                    final_content = event_data.get("content", final_content)
                    final_attention = event_data.get("needs_attention", False)
                    final_tools = event_data.get("tool_calls", [])
                    done_payload = {**event_data, "conversation_id": cid}
                    yield f"event: done\ndata: {json.dumps(done_payload)}\n\n"
                elif event_type == "error":
                    yield f"event: error\ndata: {json.dumps(event_data)}\n\n"

            # Persist avatar response in Supabase
            if final_content.strip():
                save_message(
                    conversation_id=cid,
                    role="avatar",
                    content=final_content,
                    conversation_name=visitor_name,
                    needs_attention=final_attention,
                    read=False,
                    tool_calls=final_tools,
                )

        except Exception as error:
            yield f"event: error\ndata: {json.dumps(str(error))}\n\n"

    response = StreamingResponse(
        sse_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
    response.set_cookie(
        key=VISITOR_COOKIE_NAME,
        value=cid,
        max_age=VISITOR_COOKIE_MAX_AGE,
        samesite="none" if is_secure else "lax",
        secure=is_secure,
        path="/",
    )
    return response


# --- Admin Endpoints ---

@app.post("/admin/login")
def admin_login(payload: LoginRequest, request: Request, response: Response):
    """Authenticate admin and issue signed session cookie."""
    if not settings.admin_password:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Admin password is not configured on the server.",
        )

    if not secrets.compare_digest(payload.password, settings.admin_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect password.",
        )

    token = admin_serializer.dumps({"role": "admin"})
    is_secure = should_use_secure_cookie(request)
    response.set_cookie(
        key=ADMIN_COOKIE_NAME,
        value=token,
        max_age=ADMIN_SESSION_MAX_AGE,
        httponly=True,
        samesite="none" if is_secure else "lax",
        secure=is_secure,
        path="/",
    )
    return {"authenticated": True, "owner_name": settings.owner_name}


@app.post("/admin/logout")
def admin_logout(request: Request, response: Response):
    """Log out admin by clearing the session cookie."""
    is_secure = should_use_secure_cookie(request)
    response.delete_cookie(
        key=ADMIN_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=is_secure,
        samesite="none" if is_secure else "lax",
    )
    return {"authenticated": False}


@app.get("/admin/me")
def admin_me(request: Request):
    """Check current admin authentication status."""
    token = request.cookies.get(ADMIN_COOKIE_NAME)
    if not token:
        return {"authenticated": False}
    try:
        data = admin_serializer.loads(token, max_age=ADMIN_SESSION_MAX_AGE)
        return {
            "authenticated": data.get("role") == "admin",
            "owner_name": settings.owner_name,
        }
    except Exception:
        return {"authenticated": False}


@app.get("/api/admin/conversations")
def get_conversations_list(_: dict = Depends(require_admin)):
    """Retrieve inbox conversation threads for the admin dashboard."""
    return get_admin_conversations()


@app.get("/api/admin/conversations/{conversation_id}")
def open_conversation_thread(conversation_id: str, _: dict = Depends(require_admin)):
    """Open thread as admin: marks messages read, clears needs_attention, returns thread."""
    messages = open_conversation_as_admin(conversation_id)
    convo_name = None
    for m in messages:
        if m.get("conversation_name"):
            convo_name = m["conversation_name"]
            break

    return {
        "conversation_id": conversation_id,
        "conversation_name": convo_name,
        "messages": messages,
    }


@app.post("/api/admin/conversations/{conversation_id}/reply")
def reply_as_human(
    conversation_id: str,
    payload: AdminReplyRequest,
    _: dict = Depends(require_admin),
):
    """Post a reply as the human owner in the conversation thread."""
    convo_name = get_conversation_name(conversation_id)
    saved = save_human_reply(
        conversation_id=conversation_id,
        content=payload.content.strip(),
        conversation_name=convo_name,
    )
    return saved


@app.post("/api/admin/conversations/{conversation_id}/resolve")
def resolve_conversation_attention(
    conversation_id: str,
    _: dict = Depends(require_admin),
):
    """Mark a conversation as resolved, clearing the needs_attention flag."""
    mark_conversation_resolved(conversation_id)
    return {"status": "resolved", "conversation_id": conversation_id}


# --- Static Files / SPA Mounting ---

if FRONTEND_DIST.is_dir():
    # Mount assets directory from frontend build
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/admin{full_path:path}")
    def serve_admin_spa(full_path: str = ""):
        admin_html = FRONTEND_DIST / "admin.html"
        if admin_html.is_file():
            return FileResponse(str(admin_html))
        index_html = FRONTEND_DIST / "index.html"
        if index_html.is_file():
            return FileResponse(str(index_html))
        raise HTTPException(status_code=404, detail="Admin page not found.")

    @app.get("/{full_path:path}")
    def serve_frontend_spa(full_path: str = ""):
        # Check if the requested file directly exists in dist (e.g. icons.svg, favicon.ico)
        target = FRONTEND_DIST / full_path
        if full_path and target.is_file():
            return FileResponse(str(target))
        # Fallback to index.html
        index_html = FRONTEND_DIST / "index.html"
        if index_html.is_file():
            return FileResponse(str(index_html))
        raise HTTPException(status_code=404, detail="Page not found.")
