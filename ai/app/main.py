import asyncio
import hmac
import json
import logging
import os
import time
from collections import deque
from collections.abc import Callable

import anyio
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send

from app.answering import (
    AnsweringError,
    AnswerModelUnavailableError,
    AnswerSchemaError,
    answer_question,
)
from app.embeddings import EmbeddingError, embed_query, embed_transcript
from app.error_logging import format_safe_error_meta
from app.extraction import (
    ExtractionError,
    ExtractionSchemaError,
    ModelUnavailableError,
    TranscriptTooLongError,
)
from app.graph import run_analysis_graph
from app.schemas import (
    AnalyzeRequest,
    AnswerRequest,
    AnswerResponse,
    AnswerSource,
    EmbedQueryRequest,
    EmbedQueryResponse,
    EmbedRequest,
    EmbedResponse,
    ErrorDetail,
    ErrorResponse,
    VerifiedExtractionResult,
)

logger = logging.getLogger("meetpilot.ai")

_DOCS_ENABLED = os.environ.get("DOCS_ENABLED", "false").lower() == "true"
_RATE_WINDOW_SECONDS = 60.0
_rate_limit_timestamps: deque[float] = deque()

AnalysisRunner = Callable[[str], VerifiedExtractionResult]
EmbedRunner = Callable[[str], EmbedResponse]
EmbedQueryRunner = Callable[[str], EmbedQueryResponse]
AnswerRunner = Callable[[str, list[AnswerSource]], AnswerResponse]


class _RateLimitExceededError(Exception):
    pass


def _error_payload(code: str, message: str) -> dict:
    return ErrorResponse(error=ErrorDetail(code=code, message=message)).model_dump()


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content=_error_payload(code, message))


async def _send_error_json(send: Send, status_code: int, code: str, message: str) -> None:
    body = json.dumps(_error_payload(code, message)).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": status_code,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii")),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})


def reset_rate_limiter() -> None:
    """Clear rate-limit state (used by tests)."""
    _rate_limit_timestamps.clear()


def check_ai_rate_limit() -> None:
    """Enforce a sliding-window per-minute limit across AI routes (D24)."""
    limit = int(os.environ.get("AI_RATE_LIMIT_PER_MINUTE", "60"))
    now = time.monotonic()
    cutoff = now - _RATE_WINDOW_SECONDS
    while _rate_limit_timestamps and _rate_limit_timestamps[0] <= cutoff:
        _rate_limit_timestamps.popleft()
    if len(_rate_limit_timestamps) >= limit:
        raise _RateLimitExceededError()
    _rate_limit_timestamps.append(now)


def get_analysis_runner() -> AnalysisRunner:
    return run_analysis_graph


def get_embed_runner() -> EmbedRunner:
    return embed_transcript


def get_embed_query_runner() -> EmbedQueryRunner:
    return embed_query


def get_answer_runner() -> AnswerRunner:
    return answer_question


app = FastAPI(
    title="MeetPilot AI Service",
    description="Stateless AI processing and RAG answering service",
    docs_url="/docs" if _DOCS_ENABLED else None,
    redoc_url="/redoc" if _DOCS_ENABLED else None,
)


class MaxBodySizeMiddleware:
    """Reject requests whose body exceeds MAX_REQUEST_BYTES before JSON parsing (D24)."""

    def __init__(self, asgi_app: ASGIApp):
        self.app = asgi_app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        max_bytes = int(os.environ.get("MAX_REQUEST_BYTES", "10485760"))
        headers = {k.lower(): v for k, v in scope.get("headers", [])}
        raw_length = headers.get(b"content-length")
        if raw_length is not None:
            try:
                content_length = int(raw_length)
            except ValueError:
                content_length = -1
            if content_length < 0 or content_length > max_bytes:
                await _send_error_json(
                    send,
                    413,
                    "PAYLOAD_TOO_LARGE",
                    f"Request body exceeds {max_bytes} bytes limit.",
                )
                return

        chunks: list[bytes] = []
        total_bytes = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                continue
            chunk = message.get("body", b"")
            total_bytes += len(chunk)
            if total_bytes > max_bytes:
                await _send_error_json(
                    send,
                    413,
                    "PAYLOAD_TOO_LARGE",
                    f"Request body exceeds {max_bytes} bytes limit.",
                )
                return
            chunks.append(chunk)
            if not message.get("more_body", False):
                break

        body_sent = False

        async def replay_receive():
            nonlocal body_sent
            if not body_sent:
                body_sent = True
                return {"type": "http.request", "body": b"".join(chunks), "more_body": False}
            return await receive()

        await self.app(scope, replay_receive, send)


class AIKeyMiddleware(BaseHTTPMiddleware):
    """Reject any request that lacks the correct X-AI-Key header.

    /health is public so Render and monitoring can reach it without the key.
    All other routes require the shared Express <-> FastAPI secret (D24).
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


# Registered inner-first so AIKeyMiddleware verifies auth before reading any request body
app.add_middleware(MaxBodySizeMiddleware)
app.add_middleware(AIKeyMiddleware)

from app.diagnostics import router as diagnostics_router  # noqa: E402

app.include_router(diagnostics_router)


@app.exception_handler(_RateLimitExceededError)
async def _rate_limit_handler(_request: Request, _exc: _RateLimitExceededError):
    return _error_response(429, "RATE_LIMITED", "Rate limit exceeded. Try again later.")


@app.exception_handler(RequestValidationError)
async def _validation_error_handler(_request: Request, _exc: RequestValidationError):
    # Omit Pydantic `input` details so transcript text is never echoed or logged (D24)
    return _error_response(422, "VALIDATION_ERROR", "Invalid request payload.")


@app.api_route("/health", methods=["GET", "HEAD"])
async def health_check():
    return {"status": "ok", "service": "meetpilot-ai"}


@app.get("/health/verify")
async def health_verify():
    """Authenticated health check for internal services (Express <-> FastAPI).

    Verifies the shared X-AI-Key via AIKeyMiddleware (D24).
    """
    return {"status": "ok", "service": "meetpilot-ai", "authenticated": True}


@app.post(
    "/analyze",
    response_model=VerifiedExtractionResult,
    dependencies=[Depends(check_ai_rate_limit)],
)
async def analyze_transcript(
    payload: AnalyzeRequest,
    runner: AnalysisRunner = Depends(get_analysis_runner),
):
    """Run the bounded analysis graph on a transcript and return verified output (D15, D34)."""
    timeout_seconds = float(os.environ.get("AI_ANALYZE_TIMEOUT_SECONDS", "170"))
    started_at = time.monotonic()

    def _elapsed_ms() -> int:
        return int((time.monotonic() - started_at) * 1000)

    try:
        result = await asyncio.wait_for(
            anyio.to_thread.run_sync(runner, payload.transcript),
            timeout=timeout_seconds,
        )
    except TranscriptTooLongError as exc:
        logger.warning("analyze rejected code=TRANSCRIPT_TOO_LONG duration_ms=%d", _elapsed_ms())
        return _error_response(400, "TRANSCRIPT_TOO_LONG", str(exc))
    except ExtractionSchemaError as exc:
        logger.warning(
            "analyze failed code=EXTRACTION_SCHEMA_FAILED duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(502, "EXTRACTION_SCHEMA_FAILED", str(exc))
    except (ModelUnavailableError, ExtractionError) as exc:
        logger.warning(
            "analyze failed code=AI_MODEL_ERROR duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(502, "AI_MODEL_ERROR", str(exc))
    except TimeoutError:
        logger.warning("analyze failed code=AI_TIMEOUT duration_ms=%d", _elapsed_ms())
        return _error_response(504, "AI_TIMEOUT", "Analysis timed out. Try again later.")
    except Exception as exc:
        logger.error(
            "analyze failed code=INTERNAL_ERROR duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(500, "INTERNAL_ERROR", "Analysis failed due to an internal error.")

    logger.info(
        "analyze completed decisions=%d action_items=%d duration_ms=%d",
        len(result.decisions),
        len(result.action_items),
        _elapsed_ms(),
    )
    return result


@app.post(
    "/embed",
    response_model=EmbedResponse,
    dependencies=[Depends(check_ai_rate_limit)],
)
async def embed_meeting_transcript(
    payload: EmbedRequest,
    runner: EmbedRunner = Depends(get_embed_runner),
):
    """Chunk a transcript and compute 1536-dim document embeddings (D16, D39)."""
    timeout_seconds = float(os.environ.get("AI_EMBED_TIMEOUT_SECONDS", "170"))
    started_at = time.monotonic()

    def _elapsed_ms() -> int:
        return int((time.monotonic() - started_at) * 1000)

    try:
        result = await asyncio.wait_for(
            anyio.to_thread.run_sync(runner, payload.transcript),
            timeout=timeout_seconds,
        )
    except EmbeddingError as exc:
        logger.warning(
            "embed failed code=EMBEDDING_FAILED duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(502, "EMBEDDING_FAILED", str(exc))
    except TimeoutError:
        logger.warning("embed failed code=AI_TIMEOUT duration_ms=%d", _elapsed_ms())
        return _error_response(504, "AI_TIMEOUT", "Embedding timed out. Try again later.")
    except Exception as exc:
        logger.error(
            "embed failed code=INTERNAL_ERROR duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(500, "INTERNAL_ERROR", "Embedding failed due to an internal error.")

    logger.info(
        "embed completed chunks=%d dimensions=%d duration_ms=%d",
        len(result.chunks),
        result.dimensions,
        _elapsed_ms(),
    )
    return result


@app.post(
    "/embed-query",
    response_model=EmbedQueryResponse,
    dependencies=[Depends(check_ai_rate_limit)],
)
async def embed_search_query(
    payload: EmbedQueryRequest,
    runner: EmbedQueryRunner = Depends(get_embed_query_runner),
):
    """Embed a user's search question using RETRIEVAL_QUERY at 1536 dims (D16, D39)."""
    timeout_seconds = float(os.environ.get("AI_EMBED_TIMEOUT_SECONDS", "170"))
    started_at = time.monotonic()

    def _elapsed_ms() -> int:
        return int((time.monotonic() - started_at) * 1000)

    try:
        result = await asyncio.wait_for(
            anyio.to_thread.run_sync(runner, payload.question),
            timeout=timeout_seconds,
        )
    except EmbeddingError as exc:
        logger.warning(
            "embed_query failed code=EMBEDDING_FAILED duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(502, "EMBEDDING_FAILED", str(exc))
    except TimeoutError:
        logger.warning("embed_query failed code=AI_TIMEOUT duration_ms=%d", _elapsed_ms())
        return _error_response(504, "AI_TIMEOUT", "Query embedding timed out. Try again later.")
    except Exception as exc:
        logger.error(
            "embed_query failed code=INTERNAL_ERROR duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(
            500, "INTERNAL_ERROR", "Query embedding failed due to an internal error."
        )

    logger.info(
        "embed_query completed dimensions=%d duration_ms=%d",
        result.dimensions,
        _elapsed_ms(),
    )
    return result


@app.post(
    "/answer",
    response_model=AnswerResponse,
    dependencies=[Depends(check_ai_rate_limit)],
)
async def answer_meeting_question(
    payload: AnswerRequest,
    runner: AnswerRunner = Depends(get_answer_runner),
):
    """Answer a question strictly from provided sources with validated citations (D18)."""
    timeout_seconds = float(os.environ.get("AI_ANSWER_TIMEOUT_SECONDS", "110"))
    started_at = time.monotonic()

    def _elapsed_ms() -> int:
        return int((time.monotonic() - started_at) * 1000)

    try:
        result = await asyncio.wait_for(
            anyio.to_thread.run_sync(runner, payload.question, payload.sources),
            timeout=timeout_seconds,
        )
    except AnswerSchemaError as exc:
        logger.warning(
            "answer failed code=ANSWER_SCHEMA_FAILED duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(502, "ANSWER_SCHEMA_FAILED", str(exc))
    except (AnswerModelUnavailableError, AnsweringError) as exc:
        logger.warning(
            "answer failed code=AI_MODEL_ERROR duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(502, "AI_MODEL_ERROR", str(exc))
    except TimeoutError:
        logger.warning("answer failed code=AI_TIMEOUT duration_ms=%d", _elapsed_ms())
        return _error_response(504, "AI_TIMEOUT", "Answer generation timed out. Try again later.")
    except Exception as exc:
        logger.error(
            "answer failed code=INTERNAL_ERROR duration_ms=%d %s",
            _elapsed_ms(),
            format_safe_error_meta(exc),
        )
        return _error_response(
            500, "INTERNAL_ERROR", "Answer generation failed due to an internal error."
        )

    logger.info(
        "answer completed answerable=%s sources=%d citations=%d duration_ms=%d",
        result.answerable,
        len(payload.sources),
        len(result.citations),
        _elapsed_ms(),
    )
    return result
