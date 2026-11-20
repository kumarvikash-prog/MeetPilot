import hmac
import os

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

_DOCS_ENABLED = os.environ.get("DOCS_ENABLED", "false").lower() == "true"

app = FastAPI(
    title="MeetPilot AI Service",
    description="Stateless AI processing and RAG answering service",
    docs_url="/docs" if _DOCS_ENABLED else None,
    redoc_url="/redoc" if _DOCS_ENABLED else None,
)


class AIKeyMiddleware(BaseHTTPMiddleware):
    """Reject any request that lacks the correct X-AI-Key header.

    /health is public so Render and monitoring can reach it without the key.
    All other routes require the shared Express ↔ FastAPI secret (D24).
    """

    async def dispatch(self, request: Request, call_next):
        if request.url.path == "/health":
            return await call_next(request)

        expected = os.environ.get("AI_SERVICE_KEY", "")
        provided = request.headers.get("x-ai-key", "")

        # Constant-time comparison to prevent timing attacks
        if not expected or not hmac.compare_digest(expected, provided):
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        return await call_next(request)


app.add_middleware(AIKeyMiddleware)


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "meetpilot-ai"}


@app.get("/health/verify")
async def health_verify():
    """Authenticated health check for internal services (Express ↔ FastAPI).

    Verifies the shared X-AI-Key via AIKeyMiddleware (D24).
    """
    return {"status": "ok", "service": "meetpilot-ai", "authenticated": True}
