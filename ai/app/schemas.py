from typing import Literal

from pydantic import BaseModel, Field, field_validator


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


class VerifiedDecisionItem(DecisionItem):
    # Populated exclusively in Python by verifier.py, never by the LLM (D13)
    evidence_verified: bool = False


class VerifiedActionItem(ActionItem):
    evidence_verified: bool = False


class VerifiedExtractionResult(BaseModel):
    summary: str = Field(min_length=1)
    key_points: list[KeyPoint]
    decisions: list[VerifiedDecisionItem]
    action_items: list[VerifiedActionItem]


class RepairTarget(BaseModel):
    item_id: str = Field(min_length=1)
    kind: Literal["decision", "action_item"]
    title: str
    description: str | None = None
    current_excerpt: str


class RepairPatch(BaseModel):
    item_id: str = Field(min_length=1)
    repaired_excerpt: str | None = None


class RepairResponse(BaseModel):
    repairs: list[RepairPatch]


class _TranscriptRequest(BaseModel):
    transcript: str = Field(min_length=1)

    @field_validator("transcript")
    @classmethod
    def _transcript_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Transcript must not be empty or whitespace-only.")
        return value


class AnalyzeRequest(_TranscriptRequest):
    pass


class EmbedRequest(_TranscriptRequest):
    pass


class EmbeddedChunk(BaseModel):
    chunk_index: int = Field(ge=0)
    content: str = Field(min_length=1)
    embedding: list[float]


class EmbedResponse(BaseModel):
    chunks: list[EmbeddedChunk]
    model: str
    dimensions: int = Field(gt=0)


class _QuestionRequest(BaseModel):
    question: str = Field(min_length=1)

    @field_validator("question")
    @classmethod
    def _question_valid(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Question must not be empty or whitespace-only.")
        if len(cleaned) > 500:
            raise ValueError("Question must be 500 characters or fewer.")
        return cleaned


class EmbedQueryRequest(_QuestionRequest):
    pass


class EmbedQueryResponse(BaseModel):
    embedding: list[float]
    model: str
    dimensions: int = Field(gt=0)


class AnswerSource(BaseModel):
    source_id: str = Field(min_length=1)
    meeting_title: str = Field(min_length=1)
    meeting_date: str | None = None
    content: str = Field(min_length=1)

    @field_validator("source_id", "meeting_title", "content")
    @classmethod
    def _field_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Field must not be empty or whitespace-only.")
        return value


class AnswerRequest(_QuestionRequest):
    sources: list[AnswerSource] = Field(min_length=1)

    @field_validator("sources")
    @classmethod
    def _unique_source_ids(cls, sources: list[AnswerSource]) -> list[AnswerSource]:
        seen: set[str] = set()
        for source in sources:
            if source.source_id in seen:
                raise ValueError("Duplicate source_id values are not allowed.")
            seen.add(source.source_id)
        return sources


class AnswerResponse(BaseModel):
    answerable: bool
    answer: str
    citations: list[str] = Field(default_factory=list)


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
