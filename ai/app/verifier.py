from app.schemas import (
    ExtractionResult,
    VerifiedActionItem,
    VerifiedDecisionItem,
    VerifiedExtractionResult,
)


def normalize_for_verification(text: str) -> str:
    """Collapse consecutive whitespace to single spaces and casefold for substring matching."""
    return " ".join(text.split()).casefold()


def verify_excerpt(excerpt: str | None, transcript: str) -> bool:
    """Return True when excerpt occurs verbatim in transcript modulo whitespace and case (D13)."""
    if not excerpt or not transcript:
        return False

    norm_excerpt = normalize_for_verification(excerpt)
    # Guard against whitespace-only quotes, since "" in text is always True in Python
    if not norm_excerpt:
        return False

    norm_transcript = normalize_for_verification(transcript)
    if not norm_transcript:
        return False

    return norm_excerpt in norm_transcript


def verify_extraction(
    result: ExtractionResult | VerifiedExtractionResult,
    transcript: str,
) -> VerifiedExtractionResult:
    """Verify every decision and action-item excerpt and set evidence_verified."""
    norm_transcript = normalize_for_verification(transcript)

    def _matches(excerpt: str | None) -> bool:
        if not excerpt or not norm_transcript:
            return False
        norm_excerpt = normalize_for_verification(excerpt)
        return bool(norm_excerpt) and norm_excerpt in norm_transcript

    # Using List Comprehension to verify each decision
    verified_decisions = [
        VerifiedDecisionItem(
            **d.model_dump(exclude={"evidence_verified"}),
            evidence_verified=_matches(d.source_excerpt),
        )
        for d in result.decisions
    ]
    verified_actions = [
        VerifiedActionItem(
            **a.model_dump(exclude={"evidence_verified"}),
            evidence_verified=_matches(a.source_excerpt),
        )
        for a in result.action_items
    ]

    return VerifiedExtractionResult(
        summary=result.summary,
        key_points=list(result.key_points),
        decisions=verified_decisions,
        action_items=verified_actions,
    )
