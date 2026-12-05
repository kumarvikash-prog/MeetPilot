"""Run Step 7.7 Ask retrieval & grounded answering evaluation over 15 real questions.

Usage:
    uv run python eval/run_ask.py                  # from ai/
    uv run python ai/eval/run_ask.py               # from repo root
    uv run python eval/run_ask.py --threshold 0.60 # test custom threshold
"""

import argparse
import math
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

# Allow running from the repo root or from ai/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.answering import ABSTENTION_MESSAGE, AnsweringError, answer_question
from app.embeddings import embed_query, embed_transcript
from app.schemas import AnswerSource

load_dotenv()

EVAL_DIR = Path(__file__).resolve().parent
QUESTIONS_PATH = EVAL_DIR / "ask_questions.yaml"
TRANSCRIPTS_DIR = EVAL_DIR / "transcripts"
TOP_K = 8


@dataclass
class IndexedChunk:
    chunk_id: str
    meeting_key: str
    meeting_title: str
    meeting_date: str
    content: str
    embedding: list[float]


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute exact cosine similarity matching pgvector `1 - (a <=> b)`."""
    if len(vec_a) != len(vec_b) or not vec_a:
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b, strict=True))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def retrieve_top_chunks(
    query_vec: list[float],
    chunks: list[IndexedChunk],
    *,
    limit: int = TOP_K,
) -> list[tuple[IndexedChunk, float]]:
    """Rank all indexed chunks by cosine similarity descending (top K)."""
    scored = [(chunk, cosine_similarity(query_vec, chunk.embedding)) for chunk in chunks]
    scored.sort(key=lambda pair: pair[1], reverse=True)
    return scored[:limit]


def load_eval_suite(path: Path = QUESTIONS_PATH) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return data["meetings"], data["questions"]


def build_index(meetings_meta: dict[str, Any]) -> list[IndexedChunk]:
    indexed: list[IndexedChunk] = []
    for meeting_key, meta in meetings_meta.items():
        transcript_text = (TRANSCRIPTS_DIR / meta["file"]).read_text(encoding="utf-8")
        embed_res = embed_transcript(transcript_text)
        for chunk in embed_res.chunks:
            indexed.append(
                IndexedChunk(
                    chunk_id=f"{meeting_key}#{chunk.chunk_index}",
                    meeting_key=meeting_key,
                    meeting_title=meta["title"],
                    meeting_date=meta["date"],
                    content=chunk.content,
                    embedding=chunk.embedding,
                )
            )
    return indexed


def run_eval(threshold: float, *, sweep: bool = False, only_id: str | None = None) -> int:
    meetings_meta, questions = load_eval_suite()
    if only_id is not None:
        wanted = {qid.strip() for qid in only_id.split(",") if qid.strip()}
        questions = [q for q in questions if q["id"] in wanted]
        if not questions:
            print(f"No questions found matching id={only_id!r}")
            return 1
    chunk_tokens = os.environ.get("CHUNK_TOKENS", "600")
    print(f"Indexing {len(meetings_meta)} meetings with CHUNK_TOKENS={chunk_tokens}...")
    t0 = time.perf_counter()
    indexed_chunks = build_index(meetings_meta)
    index_ms = int((time.perf_counter() - t0) * 1000)
    print(f"Indexed {len(indexed_chunks)} total chunks in {index_ms} ms.")
    print(f"Active SIMILARITY_THRESHOLD = {threshold:.2f}\n")

    query_records: list[dict[str, Any]] = []
    passed = 0
    total_checked = 0

    for item in questions:
        qid = item["id"]
        category = item["category"]
        question = item["question"]
        expected_answerable = item.get("expected_answerable")
        expected_meetings = item.get("expected_meetings_all", [])
        forbidden = item.get("forbidden_substrings", [])

        started = time.perf_counter()
        q_vec = embed_query(question).embedding
        top_ranked = retrieve_top_chunks(q_vec, indexed_chunks, limit=TOP_K)
        qualifying = [(c, s) for c, s in top_ranked if s >= threshold]

        if not qualifying:
            answerable = False
            answer = ABSTENTION_MESSAGE
            citations: list[str] = []
        else:
            sources = [
                AnswerSource(
                    source_id=c.chunk_id,
                    meeting_title=c.meeting_title,
                    meeting_date=c.meeting_date,
                    content=c.content,
                )
                for c, _ in qualifying
            ]
            try:
                ans = answer_question(question, sources)
                answerable = ans.answerable
                answer = ans.answer
                citations = ans.citations
            except AnsweringError as exc:
                answerable = False
                answer = f"[ERROR: {type(exc).__name__}] {exc}"
                citations = []

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        cited_meetings = {c_id.split("#", 1)[0] for c_id in citations}

        ok = True
        notes: list[str] = []
        if expected_answerable is not None and answerable != expected_answerable:
            ok = False
            notes.append(f"expected answerable={expected_answerable}, got {answerable}")
        if expected_answerable is True and not set(expected_meetings).issubset(cited_meetings):
            ok = False
            notes.append(
                f"missing expected citations {expected_meetings}, got {sorted(cited_meetings)}"
            )
        for bad in forbidden:
            if bad.lower() in answer.lower():
                ok = False
                notes.append(f"forbidden substring matched: {bad!r}")

        if expected_answerable is not None or forbidden:
            total_checked += 1
            if ok:
                passed += 1

        max_sim = top_ranked[0][1] if top_ranked else 0.0
        query_records.append(
            {
                "id": qid,
                "category": category,
                "expected_answerable": expected_answerable,
                "max_sim": max_sim,
                "top_ranked": top_ranked,
                "answerable": answerable,
                "ok": ok,
            }
        )

        print(f"[{qid}] ({category}) {question}", flush=True)
        print(
            f"  Status: {'PASS' if ok else 'CHECK'} | {elapsed_ms} ms | top3 similarities:",
            flush=True,
        )
        for chunk, sim in top_ranked[:3]:
            marker = "*" if sim >= threshold else " "
            print(f"    {marker} {sim:.4f}  {chunk.chunk_id} ({chunk.meeting_title})", flush=True)
        print(f"  Answerable: {answerable}", flush=True)
        print(f"  Answer:     {answer}", flush=True)
        print(f"  Citations:  {citations}", flush=True)
        if notes:
            print(f"  Notes:      {'; '.join(notes)}", flush=True)
        print(flush=True)

    ans_sims = [r["max_sim"] for r in query_records if r["expected_answerable"] is True]
    unans_sims = [r["max_sim"] for r in query_records if r["expected_answerable"] is False]
    print("=" * 72)
    print(f"Summary @ threshold={threshold:.2f}: {passed}/{total_checked} checks passed")
    if ans_sims:
        print(f"  Answerable max_sim range:   min={min(ans_sims):.4f}, max={max(ans_sims):.4f}")
    if unans_sims:
        print(f"  Unanswerable max_sim range: min={min(unans_sims):.4f}, max={max(unans_sims):.4f}")

    if sweep:
        print("\nThreshold sweep (retrieval gating separation):")
        for cand in (0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75):
            ans_pass = sum(1 for s in ans_sims if s >= cand)
            unans_abstain = sum(1 for s in unans_sims if s < cand)
            print(
                f"  t={cand:.2f}: answerable_retrieved={ans_pass}/{len(ans_sims)}, "
                f"unanswerable_abstained_pre_llm={unans_abstain}/{len(unans_sims)}"
            )

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate Step 7 Ask RAG on 15 real questions.")
    parser.add_argument(
        "--threshold",
        type=float,
        default=float(os.environ.get("SIMILARITY_THRESHOLD", "0.60")),
        help="Cosine similarity threshold (default from SIMILARITY_THRESHOLD or 0.60).",
    )
    parser.add_argument(
        "--sweep",
        action="store_true",
        help="Print retrieval separation across candidate thresholds 0.45..0.75.",
    )
    parser.add_argument(
        "--id",
        dest="only_id",
        default=None,
        help="Run only a single question ID (e.g. q09).",
    )
    args = parser.parse_args()
    return run_eval(args.threshold, sweep=args.sweep, only_id=args.only_id)


if __name__ == "__main__":
    raise SystemExit(main())
