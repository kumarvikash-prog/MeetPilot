import os

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import ValidationError

from app.prompts import EXTRACTION_PROMPT
from app.schemas import ExtractionResult

load_dotenv()

_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
# Fallback when the primary model returns 503 or an empty response (transient)
_FALLBACK_MODEL = os.environ.get("GEMINI_FALLBACK_MODEL", "gemini-3.6-flash")
_MAX_TOKENS = int(os.environ.get("MAX_TRANSCRIPT_TOKENS", "100000"))

# Errors that mean the model itself failed transiently — not schema validation failures
_TRANSIENT_ERRORS = (OSError, ConnectionError)


class TranscriptTooLongError(Exception):
    """Raised before calling the model when token count exceeds MAX_TRANSCRIPT_TOKENS (D15)."""


class ExtractionError(Exception):
    """Raised when extraction fails schema validation after the one allowed retry (D15)."""


def _make_chain(model: str):
    llm = ChatGoogleGenerativeAI(
        model=model,
        # We control retries ourselves (exactly one, on ValidationError only)
        max_retries=0,
        timeout=60,
    )
    return EXTRACTION_PROMPT | llm.with_structured_output(ExtractionResult)


def _is_schema_error(exc: Exception) -> bool:
    """True when the model responded but output was schema-invalid."""
    return isinstance(exc, (ValidationError, ValueError, AssertionError))


def _invoke(transcript: str, model: str) -> ExtractionResult:
    result = _make_chain(model).invoke({"transcript": transcript})
    if not isinstance(result, ExtractionResult):
        raise ValueError(f"Unexpected output type: {type(result)}")
    return result


def extract_from_transcript(transcript: str) -> ExtractionResult:
    """Extract summary, key points, decisions and action items from a meeting transcript.

    Raises TranscriptTooLongError if the transcript exceeds MAX_TRANSCRIPT_TOKENS.
    Raises ExtractionError if the model output is schema-invalid after the one allowed retry,
    or if both models are unavailable.
    Never logs transcript content.
    """
    llm = ChatGoogleGenerativeAI(model=_MODEL, max_retries=0, timeout=60)
    token_count = llm.get_num_tokens(transcript)
    if token_count > _MAX_TOKENS:
        raise TranscriptTooLongError(
            f"Transcript is {token_count} tokens; limit is {_MAX_TOKENS}. "
            "Upload a shorter transcript."
        )

    # --- Attempt 1 ---
    primary_schema_failed = False
    try:
        return _invoke(transcript, _MODEL)
    except Exception as exc:
        if _is_schema_error(exc):
            primary_schema_failed = True
        else:
            # Transient API error (503, empty output, etc.) — try fallback immediately
            try:
                return _invoke(transcript, _FALLBACK_MODEL)
            except Exception as fb_exc:
                if _is_schema_error(fb_exc):
                    primary_schema_failed = True
                else:
                    raise ExtractionError(
                        "Model unavailable on both primary and fallback. Try again later."
                    ) from fb_exc

    if not primary_schema_failed:
        # This path is unreachable but satisfies type checkers
        raise ExtractionError("Unexpected extraction state.")  # pragma: no cover

    # --- Attempt 2 (one retry on schema-validation failure — D15) ---
    try:
        return _invoke(transcript, _MODEL)
    except Exception as exc:
        if _is_schema_error(exc):
            raise ExtractionError(
                "Extraction output failed schema validation after one retry. "
                "Malformed output will not be saved."
            ) from exc
        # Primary 503 on retry — one last attempt on fallback
        try:
            return _invoke(transcript, _FALLBACK_MODEL)
        except Exception as inner:
            raise ExtractionError(
                "Extraction failed after retry and fallback. Try again later."
            ) from inner
