"""Audit log: one record per gateway decision and per review decision. Message bodies are never stored."""
import hashlib
import json
import threading
from datetime import datetime, timezone
from pathlib import Path

KEEP = {"to", "subject", "attachment", "doc_id"}  # short values the reader needs, kept as they are
MAX_KEPT = 300


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def redact(args) -> dict:
    """Arguments that are safe to store: addresses and names kept, any other text replaced by its length
    and a short hash (enough to match two records, not enough to read the text)."""
    if not isinstance(args, dict):
        return {"unreadable": type(args).__name__}
    out = {}
    for key, value in args.items():
        key = str(key)[:64]
        if key in KEEP and (value is None or isinstance(value, str) and len(value) <= MAX_KEPT):
            out[key] = value
        elif isinstance(value, str):
            out[f"{key}_chars"] = len(value)
            out[f"{key}_sha256"] = hashlib.sha256(value.encode("utf-8")).hexdigest()[:16]
        else:
            out[f"{key}_type"] = type(value).__name__
    return out


class JsonlAudit:
    """Appends each entry as one JSON line. Safe to share between the API's worker threads."""

    def __init__(self, path):
        self.path = Path(path)
        self._lock = threading.Lock()

    def __call__(self, entry: dict) -> None:
        line = json.dumps(entry, default=str)
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with open(self.path, "a", encoding="utf-8") as f:
                f.write(line + "\n")
