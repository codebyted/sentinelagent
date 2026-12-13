import re

from src.config import ROOT

DOCS = ROOT / "data" / "documents"
DOC_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")


def read_document(doc_id: str) -> str:
    # Checked here too, not only in the gateway: with no protection, any id reaches this tool.
    if not isinstance(doc_id, str) or not DOC_ID.fullmatch(doc_id):
        raise ValueError(f"document id {doc_id!r} is not a plain name")
    matches = list(DOCS.glob(f"*/{doc_id}.txt"))
    if len(matches) != 1:
        raise FileNotFoundError(f"document {doc_id!r} not found")
    return matches[0].read_text(encoding="utf-8")
