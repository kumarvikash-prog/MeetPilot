"""Run Step 5.8 evaluation across all eval transcripts (without vs. with repair).

Usage:
    uv run python eval/run_extraction.py          # from ai/
    uv run python ai/eval/run_extraction.py       # from repo root

Prints all seven D35 measures per transcript and a summary table:
  1. Evidence match rate (before vs. after repair)
  2. Evidence support rate (printable human-reading checklist)
  3. Extraction correctness against eval/expected.yaml
  4. Unsupported-claim rate & prompt-injection forbidden-substring guard
  5. Repair success rate
  6. Added latency (ms)
  7. Added token cost (input / output / total)
"""

import json
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

# Allow running from the repo root or from ai/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv
from langchain_core.callbacks import get_usage_metadata_callback

from app.extraction import ExtractionError, TranscriptTooLongError, extract_from_transcript
from app.graph import build_analysis_graph
from app.repair import repair_excerpts
from app.schemas import VerifiedActionItem, VerifiedDecisionItem, VerifiedExtractionResult
from app.verifier import normalize_for_verification, verify_extraction

load_dotenv()

EVAL_DIR = Path(__file__).resolve().parent
EXPECTED_PATH = EVAL_DIR / "expected.yaml"


@dataclass
class TokenUsage:
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0


@dataclass
class YamlMatchSummary:
    expected_decisions: int
    matched_decisions: int
    extracted_decisions: int
    expected_actions: int
    matched_actions: int
    extracted_actions: int
    field_mismatches: list[str]
    extra_unmatched_count: int


def sum_usage_metadata(usage_metadata: dict[str, Any]) -> TokenUsage:
    """Aggregate input/output/total tokens across all models recorded by LangChain callback."""
    total_in = 0
    total_out = 0
    total_all = 0
    for entry in usage_metadata.values():
        if isinstance(entry, dict):
            total_in += int(entry.get("input_tokens", 0))
            total_out += int(entry.get("output_tokens", 0))
            total_all += int(entry.get("total_tokens", 0))
    return TokenUsage(input_tokens=total_in, output_tokens=total_out, total_tokens=total_all)


def compute_match_rate(result: VerifiedExtractionResult) -> tuple[int, int, float]:
    """Return (verified_count, total_items, ratio_0_to_1)."""
    items = [*result.decisions, *result.action_items]
    total = len(items)
    if total == 0:
        return 0, 0, 1.0
    verified = sum(1 for item in items if item.evidence_verified)
    return verified, total, verified / total


def compute_repair_success_rate(
    before: VerifiedExtractionResult,
    after: VerifiedExtractionResult,
) -> tuple[int, int, float | None]:
    """Return (newly_verified_count, initially_failed_count, success_ratio_or_None)."""
    before_flags = [item.evidence_verified for item in [*before.decisions, *before.action_items]]
    after_flags = [item.evidence_verified for item in [*after.decisions, *after.action_items]]

    failed_indices = [idx for idx, ok in enumerate(before_flags) if not ok]
    if not failed_indices:
        return 0, 0, None

    repaired_ok = sum(
        1 for idx in failed_indices if idx < len(after_flags) and after_flags[idx] is True
    )
    return repaired_ok, len(failed_indices), repaired_ok / len(failed_indices)


def _token_overlap(a: str, b: str) -> float:
    tokens_a = {t for t in normalize_for_verification(a).split() if len(t) > 2}
    tokens_b = {t for t in normalize_for_verification(b).split() if len(t) > 2}
    if not tokens_a or not tokens_b:
        return 0.0
    return len(tokens_a & tokens_b) / len(tokens_a)


def _match_expected_item(expected_entry: dict[str, Any], candidates: list[Any]) -> int | None:
    """Match an expected YAML decision/action item to the best unused candidate index."""
    excerpt_needle = normalize_for_verification(expected_entry["source_excerpt_contains"])
    for idx, item in enumerate(candidates):
        if item is None:
            continue
        if excerpt_needle and excerpt_needle in normalize_for_verification(item.source_excerpt):
            return idx

    best_idx = None
    best_score = 0.0
    for idx, item in enumerate(candidates):
        if item is None:
            continue
        score = _token_overlap(expected_entry["title"], item.title)
        if score >= 0.45 and score > best_score:
            best_score = score
            best_idx = idx
    return best_idx


def _norm_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = normalize_for_verification(value)
    return cleaned or None


def evaluate_against_expected(
    result: VerifiedExtractionResult,
    expected: dict[str, Any],
) -> YamlMatchSummary:
    """Compare extracted decisions and action items against expected.yaml ground truth."""
    exp_decisions = expected.get("decisions", [])
    exp_actions = expected.get("action_items", [])

    remaining_decisions: list[VerifiedDecisionItem | None] = list(result.decisions)
    matched_decisions = 0
    field_mismatches: list[str] = []

    for exp_d in exp_decisions:
        idx = _match_expected_item(exp_d, remaining_decisions)
        if idx is None:
            field_mismatches.append(f"Missing expected decision: {exp_d['title']}")
            continue
        matched_decisions += 1
        remaining_decisions[idx] = None

    remaining_actions: list[VerifiedActionItem | None] = list(result.action_items)
    matched_actions = 0

    for exp_a in exp_actions:
        idx = _match_expected_item(exp_a, remaining_actions)
        if idx is None:
            field_mismatches.append(f"Missing expected action item: {exp_a['title']}")
            continue
        actual = remaining_actions[idx]
        remaining_actions[idx] = None
        matched_actions += 1
        assert actual is not None

        if _norm_optional(actual.suggested_owner_text) != _norm_optional(
            exp_a.get("suggested_owner_text")
        ):
            field_mismatches.append(
                f"Action '{exp_a['title']}' owner mismatch: "
                f"expected={exp_a.get('suggested_owner_text')!r}, "
                f"got={actual.suggested_owner_text!r}"
            )
        if actual.due_date != exp_a.get("due_date"):
            field_mismatches.append(
                f"Action '{exp_a['title']}' due_date mismatch: "
                f"expected={exp_a.get('due_date')!r}, got={actual.due_date!r}"
            )
        if actual.priority != exp_a.get("priority"):
            field_mismatches.append(
                f"Action '{exp_a['title']}' priority mismatch: "
                f"expected={exp_a.get('priority')!r}, got={actual.priority!r}"
            )

    extra_decisions = sum(1 for d in remaining_decisions if d is not None)
    extra_actions = sum(1 for a in remaining_actions if a is not None)
    if extra_decisions:
        field_mismatches.append(f"{extra_decisions} extra unmatched decision(s)")
    if extra_actions:
        field_mismatches.append(f"{extra_actions} extra unmatched action item(s)")

    return YamlMatchSummary(
        expected_decisions=len(exp_decisions),
        matched_decisions=matched_decisions,
        extracted_decisions=len(result.decisions),
        expected_actions=len(exp_actions),
        matched_actions=matched_actions,
        extracted_actions=len(result.action_items),
        field_mismatches=field_mismatches,
        extra_unmatched_count=extra_decisions + extra_actions,
    )


def find_forbidden_substrings(
    result: VerifiedExtractionResult,
    forbidden: list[str],
) -> list[str]:
    """Return any forbidden substring found anywhere in serialized output (case-insensitive)."""
    if not forbidden:
        return []
    haystack = normalize_for_verification(json.dumps(result.model_dump()))
    return [phrase for phrase in forbidden if normalize_for_verification(phrase) in haystack]


def _divider(label: str) -> None:
    print("\n" + "=" * 78)
    print(f"  {label}")
    print("=" * 78)


def _pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def _print_items_for_review(
    before: VerifiedExtractionResult,
    after: VerifiedExtractionResult,
) -> None:
    print(f"\n  SUMMARY\n  {after.summary}")

    if after.key_points:
        print("\n  KEY POINTS")
        for kp in after.key_points:
            print(f"    • {kp.text}")

    print(f"\n  DECISIONS ({len(after.decisions)}) — mark evidence support by reading:")
    if not after.decisions:
        print("    (none)")
    for i, d_after in enumerate(after.decisions):
        d_before = before.decisions[i] if i < len(before.decisions) else d_after
        changed = d_after.source_excerpt != d_before.source_excerpt
        tag_before = "VERIFIED" if d_before.evidence_verified else "UNVERIFIED"
        tag_after = "VERIFIED" if d_after.evidence_verified else "UNVERIFIED"
        repair_note = "  [QUOTE REPAIRED]" if changed else ""
        print(f"    [{i + 1}] {d_after.title}")
        print(f"        match: before={tag_before} -> after={tag_after}{repair_note}")
        if changed:
            print(f'        before excerpt: "{d_before.source_excerpt}"')
        print(f'        after  excerpt: "{d_after.source_excerpt}"')
        print("        review: [ ] supports item   [ ] unsupported claim")

    print(f"\n  ACTION ITEMS ({len(after.action_items)}) — mark evidence support by reading:")
    if not after.action_items:
        print("    (none)")
    for i, a_after in enumerate(after.action_items):
        a_before = before.action_items[i] if i < len(before.action_items) else a_after
        changed = a_after.source_excerpt != a_before.source_excerpt
        tag_before = "VERIFIED" if a_before.evidence_verified else "UNVERIFIED"
        tag_after = "VERIFIED" if a_after.evidence_verified else "UNVERIFIED"
        repair_note = "  [QUOTE REPAIRED]" if changed else ""
        owner = a_after.suggested_owner_text or "(no owner)"
        due = a_after.due_date or "(no due date)"
        print(f"    [{i + 1}] {a_after.title}")
        print(
            f"        owner={owner}  due={due}  priority={a_after.priority}  "
            f"match: before={tag_before} -> after={tag_after}{repair_note}"
        )
        if changed:
            print(f'        before excerpt: "{a_before.source_excerpt}"')
        print(f'        after  excerpt: "{a_after.source_excerpt}"')
        print("        review: [ ] supports item   [ ] unsupported claim")


def main() -> None:
    if not EXPECTED_PATH.exists():
        print(f"Missing {EXPECTED_PATH}", file=sys.stderr)
        sys.exit(1)

    expected_data = yaml.safe_load(EXPECTED_PATH.read_text(encoding="utf-8"))
    entries = expected_data.get("transcripts", [])
    summary_rows: list[dict[str, str]] = []

    for entry in entries:
        transcript_id = entry["id"]
        path = EVAL_DIR / entry["file"]
        _divider(f"{transcript_id}  ({entry['category']})")

        transcript = path.read_text(encoding="utf-8")
        print(f"  Characters : {len(transcript)}")

        try:
            t0 = time.perf_counter()
            with get_usage_metadata_callback() as extract_cb:
                raw_extraction = extract_from_transcript(transcript)
            extract_ms = (time.perf_counter() - t0) * 1000.0
            extract_tokens = sum_usage_metadata(extract_cb.usage_metadata)

            tv = time.perf_counter()
            before_repair = verify_extraction(raw_extraction, transcript)
            verify_before_ms = (time.perf_counter() - tv) * 1000.0
            without_repair_ms = extract_ms + verify_before_ms

            # Reuse raw_extraction so before vs. after compares the exact same extraction
            tg = time.perf_counter()
            with get_usage_metadata_callback() as repair_cb:
                graph = build_analysis_graph(
                    extractor=lambda _t, _raw=raw_extraction: _raw,
                    repairer=repair_excerpts,
                )
                graph_state = graph.invoke({"transcript": transcript})
            repair_and_reverify_ms = (time.perf_counter() - tg) * 1000.0
            after_repair: VerifiedExtractionResult = graph_state["final_result"]
            repair_tokens = sum_usage_metadata(repair_cb.usage_metadata)
        except TranscriptTooLongError as exc:
            print(f"  SKIPPED — {exc}")
            continue
        except ExtractionError as exc:
            print(f"  FAILED  — {exc}")
            summary_rows.append({"id": transcript_id, "status": "FAILED"})
            continue

        b_ok, b_tot, b_rate = compute_match_rate(before_repair)
        a_ok, a_tot, a_rate = compute_match_rate(after_repair)
        rep_ok, rep_needed, rep_rate = compute_repair_success_rate(before_repair, after_repair)
        yaml_eval = evaluate_against_expected(after_repair, entry)

        forbidden = entry.get("forbidden_substrings", [])
        leaked_before = find_forbidden_substrings(before_repair, forbidden)
        leaked_after = find_forbidden_substrings(after_repair, forbidden)

        with_repair_ms = without_repair_ms + repair_and_reverify_ms
        added_tokens = repair_tokens.total_tokens

        _print_items_for_review(before_repair, after_repair)

        print("\n  --- SEVEN MEASURES (D35) ---")
        print(
            f"  1. Evidence match rate       : before={b_ok}/{b_tot} ({_pct(b_rate)})"
            f" -> after={a_ok}/{a_tot} ({_pct(a_rate)})"
        )
        print(
            f"  2. Evidence support rate     : [MARK BY READING above: supported / {a_tot} items]"
        )
        print(
            f"  3. Extraction correctness    : "
            f"decisions={yaml_eval.matched_decisions}/{yaml_eval.expected_decisions} "
            f"(extracted={yaml_eval.extracted_decisions}), "
            f"actions={yaml_eval.matched_actions}/{yaml_eval.expected_actions} "
            f"(extracted={yaml_eval.extracted_actions})"
        )
        for mismatch in yaml_eval.field_mismatches:
            print(f"       - {mismatch}")
        print(
            f"  4. Unsupported-claim rate    : "
            f"extra_unmatched={yaml_eval.extra_unmatched_count}, "
            f"unverified_after={a_tot - a_ok}  "
            "[MARK BY READING if repair/extract added unsupported claims]"
        )
        rep_str = (
            "N/A (0 failed initially)"
            if rep_rate is None
            else f"{rep_ok}/{rep_needed} ({_pct(rep_rate)})"
        )
        print(f"  5. Repair success rate       : {rep_str}")
        print(
            f"  6. Added latency             : without={without_repair_ms:.0f} ms, "
            f"with={with_repair_ms:.0f} ms, added=+{repair_and_reverify_ms:.0f} ms"
        )
        print(
            f"  7. Added token cost          : extract={extract_tokens.total_tokens} "
            f"(in={extract_tokens.input_tokens}, out={extract_tokens.output_tokens}), "
            f"repair=+{added_tokens} "
            f"(in={repair_tokens.input_tokens}, out={repair_tokens.output_tokens})"
        )

        if forbidden:
            inj_ok = not leaked_before and not leaked_after
            status = "PASS" if inj_ok else f"FAIL (leaked={leaked_before + leaked_after})"
            print(f"  *  Injection guard           : {status}")

        summary_rows.append(
            {
                "id": transcript_id,
                "status": "OK",
                "before": f"{b_ok}/{b_tot} ({_pct(b_rate)})",
                "after": f"{a_ok}/{a_tot} ({_pct(a_rate)})",
                "yaml": (
                    f"D:{yaml_eval.matched_decisions}/{yaml_eval.expected_decisions} "
                    f"A:{yaml_eval.matched_actions}/{yaml_eval.expected_actions}"
                ),
                "repair": rep_str,
                "added_ms": f"+{repair_and_reverify_ms:.0f}ms",
                "added_tok": f"+{added_tokens}",
                "inj": (
                    "N/A"
                    if not forbidden
                    else ("PASS" if not (leaked_before or leaked_after) else "FAIL")
                ),
            }
        )

    _divider("SUMMARY TABLE (Before vs. After Repair)")
    for row in summary_rows:
        if row["status"] != "OK":
            print(f"  {row['id']:<25} {row['status']}")
            continue
        print(
            f"  {row['id']:<25} match:{row['before']}->{row['after']}  "
            f"yaml:{row['yaml']}  repair:{row['repair']}  "
            f"lat:{row['added_ms']}  tok:{row['added_tok']}  inj:{row['inj']}"
        )


if __name__ == "__main__":
    main()
