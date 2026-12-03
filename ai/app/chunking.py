import os
import re

from dotenv import load_dotenv

load_dotenv()


def estimate_tokens(text: str) -> int:
    """Conservative local token estimate staying comfortably within Gemini's 2,048-token cap."""
    words = len(text.split())
    chars_div_4 = (len(text) + 3) // 4
    return max(1, words, chars_div_4) if text.strip() else 0


def _split_oversized_unit(text: str, max_tokens: int) -> list[str]:
    """Split an oversized paragraph by lines, then words, so every piece fits max_tokens."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    units: list[str] = []

    for line in lines:
        if estimate_tokens(line) <= max_tokens:
            units.append(line)
            continue

        current_words: list[str] = []
        for word in line.split():
            candidate = " ".join([*current_words, word])
            if current_words and estimate_tokens(candidate) > max_tokens:
                units.append(" ".join(current_words))
                current_words = [word]
            else:
                current_words.append(word)
        if current_words:
            units.append(" ".join(current_words))

    return units


def _take_overlap_tail(units: list[str], overlap_tokens: int) -> list[str]:
    if overlap_tokens <= 0 or len(units) <= 1:
        return []

    tail: list[str] = []
    # Keep at least one prior unit out so the next chunk always advances past previous start
    for unit in reversed(units[1:]):
        candidate = [unit, *tail]
        if estimate_tokens("\n\n".join(candidate)) <= overlap_tokens or not tail:
            if estimate_tokens("\n\n".join(candidate)) <= overlap_tokens:
                tail = candidate
            else:
                break
        else:
            break
    return tail


def chunk_transcript(
    transcript: str,
    *,
    chunk_tokens: int | None = None,
    overlap_tokens: int | None = None,
) -> list[str]:
    """Split a transcript into paragraph-aware chunks with bounded token overlap (D16)."""
    target_tokens = (
        chunk_tokens if chunk_tokens is not None else int(os.environ.get("CHUNK_TOKENS", "600"))
    )
    overlap = (
        overlap_tokens
        if overlap_tokens is not None
        else int(os.environ.get("CHUNK_OVERLAP_TOKENS", "100"))
    )

    if target_tokens <= 0:
        raise ValueError("CHUNK_TOKENS must be positive.")
    if overlap < 0 or overlap >= target_tokens:
        raise ValueError("CHUNK_OVERLAP_TOKENS must be >= 0 and < CHUNK_TOKENS.")

    raw_paragraphs = [p.strip() for p in re.split(r"\n\s*\n", transcript) if p.strip()]
    if not raw_paragraphs:
        return []

    units: list[str] = []
    for paragraph in raw_paragraphs:
        if estimate_tokens(paragraph) <= target_tokens:
            units.append(paragraph)
        else:
            units.extend(_split_oversized_unit(paragraph, target_tokens))

    chunks: list[str] = []
    current_units: list[str] = []

    for unit in units:
        candidate = [*current_units, unit]
        if current_units and estimate_tokens("\n\n".join(candidate)) > target_tokens:
            chunks.append("\n\n".join(current_units))
            tail = _take_overlap_tail(current_units, overlap)
            # Only prepend overlap if adding the new unit still fits target_tokens
            if tail and estimate_tokens("\n\n".join([*tail, unit])) <= target_tokens:
                current_units = [*tail, unit]
            else:
                current_units = [unit]
        else:
            current_units = candidate

    if current_units:
        chunks.append("\n\n".join(current_units))

    return chunks
