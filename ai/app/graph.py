from collections.abc import Callable
from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel

from app.extraction import extract_from_transcript
from app.schemas import ExtractionResult, VerifiedExtractionResult
from app.verifier import verify_extraction


class RepairTarget(BaseModel):
    item_id: str
    kind: Literal["decision", "action_item"]
    title: str
    description: str | None = None
    current_excerpt: str


ExtractorFn = Callable[[str], ExtractionResult]
RepairerFn = Callable[[str, list[RepairTarget]], dict[str, str | None]]


class AnalysisState(TypedDict, total=False):
    transcript: str
    extraction: ExtractionResult
    verified: VerifiedExtractionResult
    repair_attempted: bool
    final_result: VerifiedExtractionResult


def _noop_repairer(_transcript: str, _targets: list[RepairTarget]) -> dict[str, str | None]:
    # Placeholder until Step 5.6 wires the bounded Gemini repair prompt and schema
    return {}


def _has_unverified_items(verified: VerifiedExtractionResult) -> bool:
    return any(not d.evidence_verified for d in verified.decisions) or any(
        not a.evidence_verified for a in verified.action_items
    )


def _collect_failed_targets(verified: VerifiedExtractionResult) -> list[RepairTarget]:
    targets: list[RepairTarget] = []
    for i, d in enumerate(verified.decisions):
        if not d.evidence_verified:
            targets.append(
                RepairTarget(
                    item_id=f"decision:{i}",
                    kind="decision",
                    title=d.title,
                    description=d.description,
                    current_excerpt=d.source_excerpt,
                )
            )
    for i, a in enumerate(verified.action_items):
        if not a.evidence_verified:
            targets.append(
                RepairTarget(
                    item_id=f"action_item:{i}",
                    kind="action_item",
                    title=a.title,
                    description=a.description,
                    current_excerpt=a.source_excerpt,
                )
            )
    return targets


def _apply_repairs(items, prefix: str, sent_ids: set[str], repairs: dict[str, str | None]):
    updated = []
    for i, item in enumerate(items):
        item_id = f"{prefix}:{i}"
        if item.evidence_verified or item_id not in sent_ids:
            updated.append(item)
            continue
        candidate = repairs.get(item_id)
        # Keep original excerpt if repair is None/empty; never alter other fields (D34)
        if isinstance(candidate, str) and candidate.strip():
            updated.append(item.model_copy(update={"source_excerpt": candidate}))
        else:
            updated.append(item)
    return updated


def route_after_verify(state: AnalysisState) -> Literal["repair", "finalize"]:
    """Route to repair at most once when any quote failed verification (D34)."""
    if state.get("repair_attempted", False):
        return "finalize"
    verified = state.get("verified")
    if verified is not None and _has_unverified_items(verified):
        return "repair"
    return "finalize"


def build_analysis_graph(
    extractor: ExtractorFn | None = None,
    repairer: RepairerFn | None = None,
):
    """Build and compile the in-memory analysis LangGraph without checkpointing (D34)."""
    extract_fn = extractor or extract_from_transcript
    repair_fn = repairer or _noop_repairer

    def extract_node(state: AnalysisState) -> AnalysisState:
        extraction = extract_fn(state["transcript"])
        return {"extraction": extraction, "repair_attempted": False}

    def verify_node(state: AnalysisState) -> AnalysisState:
        source = state["verified"] if "verified" in state else state["extraction"]
        verified = verify_extraction(source, state["transcript"])
        return {"verified": verified}

    def repair_node(state: AnalysisState) -> AnalysisState:
        verified = state["verified"]
        failed_targets = _collect_failed_targets(verified)
        sent_ids = {t.item_id for t in failed_targets}

        repairs = repair_fn(state["transcript"], failed_targets) if failed_targets else {}
        if not isinstance(repairs, dict):
            repairs = {}

        repaired_verified = verified.model_copy(
            update={
                "decisions": _apply_repairs(verified.decisions, "decision", sent_ids, repairs),
                "action_items": _apply_repairs(
                    verified.action_items, "action_item", sent_ids, repairs
                ),
            }
        )
        return {"verified": repaired_verified, "repair_attempted": True}

    def finalize_node(state: AnalysisState) -> AnalysisState:
        return {"final_result": state["verified"]}

    builder = StateGraph(AnalysisState)
    builder.add_node("extract", extract_node)
    builder.add_node("verify", verify_node)
    builder.add_node("repair", repair_node)
    builder.add_node("finalize", finalize_node)

    builder.add_edge(START, "extract")
    builder.add_edge("extract", "verify")
    builder.add_conditional_edges(
        "verify",
        route_after_verify,
        {"repair": "repair", "finalize": "finalize"},
    )
    builder.add_edge("repair", "verify")
    builder.add_edge("finalize", END)

    return builder.compile(checkpointer=False)


def run_analysis_graph(
    transcript: str,
    *,
    extractor: ExtractorFn | None = None,
    repairer: RepairerFn | None = None,
) -> VerifiedExtractionResult:
    """Run the bounded extract -> verify -> [repair -> verify] -> finalize graph in memory."""
    graph = build_analysis_graph(extractor=extractor, repairer=repairer)
    final_state = graph.invoke({"transcript": transcript})
    return final_state["final_result"]
