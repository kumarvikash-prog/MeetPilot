import json
import logging
import os
from typing import Any

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import ValidationError

from app.error_logging import format_safe_error_meta
from app.prompts import REPAIR_PROMPT
from app.schemas import RepairResponse, RepairTarget

load_dotenv()

logger = logging.getLogger("meetpilot.ai.repair")

_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")


def _make_repair_chain(llm: Any = None):
    if llm is None:
        llm = ChatGoogleGenerativeAI(
            model=_MODEL,
            # Bounded single repair attempt only: never retry on malformed output (D34)
            max_retries=0,
            timeout=120,
        )
    return REPAIR_PROMPT | llm.with_structured_output(RepairResponse)


def repair_excerpts(
    transcript: str,
    targets: list[RepairTarget],
    *,
    llm: Any = None,
) -> dict[str, str | None]:
    """Make at most one LLM call to repair failed source excerpts (D34).

    Returns a mapping from valid failed item_id to repaired_excerpt (or None).
    On malformed output, invalid types, or API errors, returns {} without retrying.
    Never logs transcript content or item text.
    """
    if not targets:
        return {}

    sent_ids = {t.item_id for t in targets}
    failed_items_json = json.dumps([t.model_dump() for t in targets], indent=2)

    try:
        response = _make_repair_chain(llm=llm).invoke(
            {
                "failed_items_json": failed_items_json,
                "transcript": transcript,
            }
        )
    except (ValidationError, Exception) as exc:
        logger.warning(
            "repair failed model=%s targets=%d %s",
            _MODEL,
            len(targets),
            format_safe_error_meta(exc),
        )
        return {}

    if not isinstance(response, RepairResponse):
        logger.warning(
            "repair failed model=%s unexpected_type=%s",
            _MODEL,
            type(response).__name__,
        )
        return {}

    repairs: dict[str, str | None] = {}
    for patch in response.repairs:
        if patch.item_id not in sent_ids or patch.item_id in repairs:
            continue
        excerpt = patch.repaired_excerpt
        repairs[patch.item_id] = excerpt if isinstance(excerpt, str) and excerpt.strip() else None

    return repairs
