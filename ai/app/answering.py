import logging
import os
from typing import Any
from xml.sax.saxutils import escape

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import ValidationError

from app.error_logging import format_safe_error_meta
from app.prompts import ANSWER_PROMPT
from app.schemas import AnswerResponse, AnswerSource

load_dotenv()

logger = logging.getLogger("meetpilot.ai.answering")

ABSTENTION_MESSAGE = "Not enough evidence in your meetings."


class AnsweringError(Exception):
    """Base error raised when grounded answering fails."""


class AnswerSchemaError(AnsweringError):
    """Raised when answer output fails Pydantic schema validation after one retry."""


class AnswerModelUnavailableError(AnsweringError):
    """Raised when primary and fallback models fail transiently."""


def _model_config() -> tuple[str, str]:
    primary = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
    fallback = os.environ.get("GEMINI_FALLBACK_MODEL", "gemini-3.6-flash")
    return primary, fallback


def _is_schema_error(exc: Exception) -> bool:
    return isinstance(exc, (ValidationError, ValueError, AssertionError))


def _escape_xml(value: str) -> str:
    return escape(value, entities={'"': "&quot;"})


def format_sources(sources: list[AnswerSource]) -> str:
    """Format retrieved chunks as numbered XML elements to prevent framing breakout."""
    blocks: list[str] = []
    for idx, src in enumerate(sources, start=1):
        date_attr = _escape_xml(src.meeting_date) if src.meeting_date else "unknown"
        blocks.append(
            f'<source index="{idx}" source_id="{_escape_xml(src.source_id)}" '
            f'meeting_title="{_escape_xml(src.meeting_title)}" meeting_date="{date_attr}">\n'
            f"{_escape_xml(src.content)}\n"
            f"</source>"
        )
    return "\n\n".join(blocks)


def sanitize_answer(raw: AnswerResponse, valid_source_ids: set[str]) -> AnswerResponse:
    """Enforce citation integrity: drop unknown IDs and abstain if no valid citation remains."""
    valid_citations = [cid for cid in dict.fromkeys(raw.citations) if cid in valid_source_ids]
    cleaned_answer = raw.answer.strip()
    if not raw.answerable or not valid_citations or not cleaned_answer:
        return AnswerResponse(
            answerable=False,
            answer=ABSTENTION_MESSAGE,
            citations=[],
        )
    return AnswerResponse(
        answerable=True,
        answer=cleaned_answer,
        citations=valid_citations,
    )


def _make_chain(model: str, llm: Any = None):
    if llm is None:
        llm_timeout = int(os.environ.get("AI_ANSWER_LLM_TIMEOUT_SECONDS", "45"))
        llm = ChatGoogleGenerativeAI(
            model=model,
            max_retries=0,
            timeout=llm_timeout,
        )
    return ANSWER_PROMPT | llm.with_structured_output(AnswerResponse)


def _invoke(
    question: str,
    formatted_sources: str,
    model: str,
    llm: Any = None,
) -> AnswerResponse:
    result = _make_chain(model, llm=llm).invoke(
        {"question": _escape_xml(question), "formatted_sources": formatted_sources}
    )
    if not isinstance(result, AnswerResponse):
        raise ValueError(f"Unexpected output type: {type(result)}")
    return result


def _invoke_with_injected_llm(
    question: str,
    formatted_sources: str,
    primary: str,
    llm: Any,
) -> AnswerResponse:
    try:
        return _invoke(question, formatted_sources, primary, llm=llm)
    except Exception as exc:
        if not _is_schema_error(exc):
            raise AnswerModelUnavailableError("Answering failed on provided model.") from exc
    try:
        return _invoke(question, formatted_sources, primary, llm=llm)
    except Exception as exc:
        raise AnswerSchemaError("Answer output failed schema validation after one retry.") from exc


def _invoke_with_fallback_and_retry(
    question: str,
    formatted_sources: str,
    primary: str,
    fallback: str,
) -> AnswerResponse:
    primary_schema_failed = False
    try:
        return _invoke(question, formatted_sources, primary)
    except Exception as exc:
        is_schema = _is_schema_error(exc)
        logger.warning(
            "answer attempt=1 stage=primary failed model=%s schema_error=%s %s",
            primary,
            is_schema,
            format_safe_error_meta(exc),
        )
        if is_schema:
            primary_schema_failed = True
        else:
            try:
                return _invoke(question, formatted_sources, fallback)
            except Exception as fb_exc:
                fb_is_schema = _is_schema_error(fb_exc)
                logger.warning(
                    "answer attempt=1 stage=fallback failed model=%s schema_error=%s %s",
                    fallback,
                    fb_is_schema,
                    format_safe_error_meta(fb_exc),
                )
                if fb_is_schema:
                    primary_schema_failed = True
                else:
                    raise AnswerModelUnavailableError(
                        "Model unavailable on both primary and fallback. Try again later."
                    ) from fb_exc

    if not primary_schema_failed:  # pragma: no cover
        raise AnsweringError("Unexpected answering state.")

    try:
        return _invoke(question, formatted_sources, primary)
    except Exception as exc:
        is_schema = _is_schema_error(exc)
        logger.warning(
            "answer attempt=2 stage=primary failed model=%s schema_error=%s %s",
            primary,
            is_schema,
            format_safe_error_meta(exc),
        )
        if is_schema:
            raise AnswerSchemaError(
                "Answer output failed schema validation after one retry."
            ) from exc
        try:
            return _invoke(question, formatted_sources, fallback)
        except Exception as inner:
            inner_is_schema = _is_schema_error(inner)
            logger.warning(
                "answer attempt=2 stage=fallback failed model=%s schema_error=%s %s",
                fallback,
                inner_is_schema,
                format_safe_error_meta(inner),
            )
            if inner_is_schema:
                raise AnswerSchemaError(
                    "Answer output failed schema validation after one retry."
                ) from inner
            raise AnswerModelUnavailableError(
                "Answering failed after retry and fallback. Try again later."
            ) from inner


def answer_question(
    question: str,
    sources: list[AnswerSource],
    *,
    llm: Any = None,
) -> AnswerResponse:
    """Answer a question strictly from provided sources and enforce citation validity (D18)."""
    cleaned_question = question.strip()
    if not cleaned_question:
        raise AnsweringError("Question must not be empty.")
    if not sources:
        raise AnsweringError("At least one source is required.")

    primary, fallback = _model_config()
    formatted_sources = format_sources(sources)
    valid_source_ids = {src.source_id for src in sources}

    if llm is not None:
        raw = _invoke_with_injected_llm(cleaned_question, formatted_sources, primary, llm)
    else:
        raw = _invoke_with_fallback_and_retry(
            cleaned_question, formatted_sources, primary, fallback
        )

    return sanitize_answer(raw, valid_source_ids)
