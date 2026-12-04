from typing import Any

from pydantic import ValidationError


def _safe_short_attr(obj: Any, attr: str) -> str | None:
    value = getattr(obj, attr, None)
    if isinstance(value, int):
        return str(value)
    if isinstance(value, str):
        cleaned = value.strip()
        if cleaned and len(cleaned) <= 40 and "\n" not in cleaned:
            return cleaned
    return None


def format_safe_error_meta(exc: BaseException) -> str:
    """Return safe diagnostic metadata for logs without exposing transcripts or keys."""
    parts = [f"exc_type={type(exc).__name__}"]

    cause = exc.__cause__ or exc.__context__
    if cause is not None:
        parts.append(f"cause_type={type(cause).__name__}")

    for obj in (exc, cause):
        if obj is None:
            continue
        code = _safe_short_attr(obj, "status_code") or _safe_short_attr(obj, "code")
        if code is not None:
            parts.append(f"status_code={code}")
            break

    for obj in (exc, cause):
        if obj is None:
            continue
        status = _safe_short_attr(obj, "status")
        if status is not None:
            parts.append(f"api_status={status}")
            break

    if isinstance(exc, ValidationError):
        locs = [".".join(str(p) for p in err.get("loc", ())) for err in exc.errors()[:5]]
        if locs:
            parts.append(f"validation_fields={','.join(locs)}")

    return " ".join(parts)
