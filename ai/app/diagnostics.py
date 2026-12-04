
import hashlib
import logging
import os

from fastapi import APIRouter, Depends
from langchain_google_genai import ChatGoogleGenerativeAI

from app.main import AIKeyMiddleware

router = APIRouter()
logger = logging.getLogger("meetpilot.ai.diagnostics")


@router.get("/diagnostics/gemini")
def diagnose_gemini():
    google_key = os.getenv("GOOGLE_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY")

    selected_key = google_key or gemini_key or ""

    fingerprint = (
        hashlib.sha256(selected_key.encode()).hexdigest()[:12]
        if selected_key else "NO_KEY"
    )

    model_name = os.getenv(
        "GEMINI_MODEL",
        "gemini-4-hydrogen"
    )

    result = {
        "model": model_name,
        "google_api_key_present": bool(google_key),
        "gemini_api_key_present": bool(gemini_key),
        "selected_key_fingerprint": fingerprint,
        "vertex_mode": os.getenv(
            "GOOGLE_GENAI_USE_VERTEXAI", "unset"
        ),
        "token_counting": "not_tested",
    }

    try:
        llm = ChatGoogleGenerativeAI(
            model=model_name,
            max_retries=0,
            timeout=30,
        )

        count = llm.get_num_tokens(
            "MeetPilot production Gemini diagnostic."
        )

        result["token_counting"] = "success"
        result["token_count"] = count

    except Exception as exc:
        logger.exception("Gemini diagnostic failed")

        result["token_counting"] = "failed"
        result["error_type"] = type(exc).__name__
        result["error_message"] = str(exc)[:500]

    return result
