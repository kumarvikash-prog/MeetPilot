from typing import Literal

from pydantic import BaseModel, Field


class KeyPoint(BaseModel):
    text: str


class DecisionItem(BaseModel):
    title: str
    description: str | None = None
    # Verbatim span copied from the transcript (D13)
    source_excerpt: str = Field(min_length=1)


class ActionItem(BaseModel):
    title: str
    description: str | None = None
    # Raw text as spoken; never resolved to a user assignment (D14)
    suggested_owner_text: str | None = None
    # ISO date string only when an explicit calendar date is stated; null otherwise (D14)
    due_date: str | None = None
    priority: Literal["low", "medium", "high"] = "medium"
    # Verbatim span copied from the transcript (D13)
    source_excerpt: str = Field(min_length=1)


class ExtractionResult(BaseModel):
    summary: str = Field(min_length=1)
    key_points: list[KeyPoint]
    decisions: list[DecisionItem]
    action_items: list[ActionItem]
