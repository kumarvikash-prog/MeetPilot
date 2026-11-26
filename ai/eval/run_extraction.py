"""Run extraction on all 5 eval transcripts and print the results.

Usage:
    uv run python ai/eval/run_extraction.py

Read the printed output for each transcript and adjust ai/app/prompts.py
until the results look acceptable. This is a human review step, not a test.
"""

import json
import sys
from pathlib import Path

# Allow running from the repo root or from ai/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv

load_dotenv()

from app.extraction import ExtractionError, TranscriptTooLongError, extract_from_transcript  # noqa: E402

TRANSCRIPTS_DIR = Path(__file__).resolve().parent / "transcripts"


def _divider(label: str) -> None:
    print("\n" + "=" * 72)
    print(f"  {label}")
    print("=" * 72)


def main() -> None:
    transcript_files = sorted(TRANSCRIPTS_DIR.glob("*.txt"))
    if not transcript_files:
        print(f"No transcript files found in {TRANSCRIPTS_DIR}", file=sys.stderr)
        sys.exit(1)

    for path in transcript_files:
        _divider(path.name)
        transcript = path.read_text(encoding="utf-8")
        print(f"  Characters : {len(transcript)}")

        try:
            result = extract_from_transcript(transcript)
        except TranscriptTooLongError as exc:
            print(f"  SKIPPED — {exc}")
            continue
        except ExtractionError as exc:
            print(f"  FAILED    — {exc}")
            continue
        except Exception as exc:
            print(f"  ERROR     — {type(exc).__name__}: {exc}")
            continue

        output = result.model_dump()

        print("  Tokens (approx via get_num_tokens): see extraction logs")
        print(f"\n  SUMMARY\n  {output['summary']}")

        if output["key_points"]:
            print("\n  KEY POINTS")
            for kp in output["key_points"]:
                print(f"    • {kp['text']}")

        if output["decisions"]:
            print(f"\n  DECISIONS ({len(output['decisions'])})")
            for i, d in enumerate(output["decisions"], 1):
                print(f"    [{i}] {d['title']}")
                if d.get("description"):
                    print(f"        {d['description']}")
                print(f'        excerpt: "{d["source_excerpt"]}"')
        else:
            print("\n  DECISIONS  (none)")

        if output["action_items"]:
            print(f"\n  ACTION ITEMS ({len(output['action_items'])})")
            for i, a in enumerate(output["action_items"], 1):
                owner = a.get("suggested_owner_text") or "(no owner)"
                due = a.get("due_date") or "(no due date)"
                print(f"    [{i}] {a['title']}")
                if a.get("description"):
                    print(f"        {a['description']}")
                print(f"        owner={owner}  due={due}  priority={a['priority']}")
                print(f'        excerpt: "{a["source_excerpt"]}"')
        else:
            print("\n  ACTION ITEMS  (none)")

    _divider("Done")
    print(json.dumps({"transcripts_run": len(transcript_files)}, indent=2))


if __name__ == "__main__":
    main()
