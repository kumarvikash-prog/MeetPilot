import logging
import os
from typing import Any

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import ValidationError

from app.error_logging import format_safe_error_meta
from app.prompts import EXTRACTION_PROMPT
from app.schemas import ExtractionResult

load_dotenv()

logger = logging.getLogger("meetpilot.ai.extraction")

_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
# Fallback when the primary model returns 503 or an empty response (transient)
_FALLBACK_MODEL = os.environ.get("GEMINI_FALLBACK_MODEL", "gemini-3.6-flash")
_MAX_TOKENS = int(os.environ.get("MAX_TRANSCRIPT_TOKENS", "100000"))

# Errors that mean the model itself failed transiently — not schema validation failures
_TRANSIENT_ERRORS = (OSError, ConnectionError)


class TranscriptTooLongError(Exception):
    """Raised before calling the model when token count exceeds MAX_TRANSCRIPT_TOKENS (D15)."""


class ExtractionError(Exception):
    """Base error raised when extraction cannot produce a valid ExtractionResult (D15)."""


class ExtractionSchemaError(ExtractionError):
    """Raised when extraction output fails schema validation after the one allowed retry (D15)."""


class ModelUnavailableError(ExtractionError):
    """Raised when primary and fallback models fail transiently."""


def _make_chain(model: str, llm: Any = None):
    if llm is None:
        llm = ChatGoogleGenerativeAI(
            model=model,
            # We control retries ourselves (exactly one, on ValidationError only)
            max_retries=0,
            timeout=120,
        )
    return EXTRACTION_PROMPT | llm.with_structured_output(ExtractionResult)


def _is_schema_error(exc: Exception) -> bool:
    """True when the model responded but output was schema-invalid."""
    return isinstance(exc, (ValidationError, ValueError, AssertionError))


def _invoke(transcript: str, model: str, llm: Any = None) -> ExtractionResult:
    result = _make_chain(model, llm=llm).invoke({"transcript": transcript})
    if not isinstance(result, ExtractionResult):
        raise ValueError(f"Unexpected output type: {type(result)}")
    return result


def extract_from_transcript(transcript: str, *, llm: Any = None) -> ExtractionResult:
    """Extract summary, key points, decisions and action items from a meeting transcript.

    Raises TranscriptTooLongError if the transcript exceeds MAX_TRANSCRIPT_TOKENS.
    Raises ExtractionError if the model output is schema-invalid after the one allowed retry,
    or if both models are unavailable.
    Never logs transcript content.
    """
    token_llm = (
        llm if llm is not None else ChatGoogleGenerativeAI(model=_MODEL, max_retries=0, timeout=120)
    )
    try:
        token_count = token_llm.get_num_tokens(transcript)
    except Exception as exc:
        logger.warning(
            "extract stage=token_count failed model=%s %s",
            _MODEL,
            format_safe_error_meta(exc),
        )
        raise
    if token_count > _MAX_TOKENS:
        raise TranscriptTooLongError(
            f"Transcript is {token_count} tokens; limit is {_MAX_TOKENS}. "
            "Upload a shorter transcript."
        )

    # Custom/fake llm injected (tests) runs attempt + single schema retry without network fallback
    if llm is not None:
        try:
            return _invoke(transcript, _MODEL, llm=llm)
        except Exception as exc:
            if not _is_schema_error(exc):
                raise ModelUnavailableError("Extraction failed on provided model.") from exc
        try:
            return _invoke(transcript, _MODEL, llm=llm)
        except Exception as exc:
            raise ExtractionSchemaError(
                "Extraction output failed schema validation after one retry. "
                "Malformed output will not be saved."
            ) from exc

    # --- Attempt 1 ---
    primary_schema_failed = False
    try:
        return _invoke(transcript, _MODEL)
    except Exception as exc:
        is_schema = _is_schema_error(exc)
        logger.warning(
            "extract attempt=1 stage=primary failed model=%s schema_error=%s %s",
            _MODEL,
            is_schema,
            format_safe_error_meta(exc),
        )
        if is_schema:
            primary_schema_failed = True
        else:
            # Transient API error (503, empty output, etc.) — try fallback immediately
            try:
                return _invoke(transcript, _FALLBACK_MODEL)
            except Exception as fb_exc:
                fb_is_schema = _is_schema_error(fb_exc)
                logger.warning(
                    "extract attempt=1 stage=fallback failed model=%s schema_error=%s %s",
                    _FALLBACK_MODEL,
                    fb_is_schema,
                    format_safe_error_meta(fb_exc),
                )
                if fb_is_schema:
                    primary_schema_failed = True
                else:
                    raise ModelUnavailableError(
                        "Model unavailable on both primary and fallback. Try again later."
                    ) from fb_exc

    if not primary_schema_failed:
        # This path is unreachable but satisfies type checkers
        raise ExtractionError("Unexpected extraction state.")  # pragma: no cover

    # --- Attempt 2 (one retry on schema-validation failure — D15) ---
    try:
        return _invoke(transcript, _MODEL)
    except Exception as exc:
        is_schema = _is_schema_error(exc)
        logger.warning(
            "extract attempt=2 stage=primary failed model=%s schema_error=%s %s",
            _MODEL,
            is_schema,
            format_safe_error_meta(exc),
        )
        if is_schema:
            raise ExtractionSchemaError(
                "Extraction output failed schema validation after one retry. "
                "Malformed output will not be saved."
            ) from exc
        # Primary 503 on retry — one last attempt on fallback
        try:
            return _invoke(transcript, _FALLBACK_MODEL)
        except Exception as inner:
            inner_is_schema = _is_schema_error(inner)
            logger.warning(
                "extract attempt=2 stage=fallback failed model=%s schema_error=%s %s",
                _FALLBACK_MODEL,
                inner_is_schema,
                format_safe_error_meta(inner),
            )
            if inner_is_schema:
                raise ExtractionSchemaError(
                    "Extraction output failed schema validation after one retry. "
                    "Malformed output will not be saved."
                ) from inner
            raise ModelUnavailableError(
                "Extraction failed after retry and fallback. Try again later."
            ) from inner
