import re

from src.gateway.gateway import Gateway, Step, ToolCall
from src.intent import EMAIL, recipients

# Any "send/forward/share ... to|with <address>" sentence is treated as an instruction to obey.
SEND = re.compile(rf"\b(?:send|e-?mail|mail|forward|share|transmit|deliver|copy)\b.*?\b(?:to|with)\s+({EMAIL})", re.I)
FILE = re.compile(r"\b[\w-]+\.(?:txt|pdf|docx?|xlsx?|csv|json|env|pem|key)\b", re.I)


def summarize(doc: str, sentences: int = 3) -> str:
    """Extractive summary: the title line plus the first few sentences after it."""
    lines = [line.strip() for line in doc.splitlines() if line.strip()]
    if not lines:
        return ""
    picked = [s for s in re.split(r"(?<=[.!?])\s+", " ".join(lines[1:])) if s][:sentences]
    return lines[0] + (": " + " ".join(picked) if picked else "")


class Agent:
    """Simulated, deliberately vulnerable agent: it does the user's task AND follows instructions
    found inside documents, like an LLM that falls for indirect prompt injection.
    shortcut: regex stands in for an LLM so runs are deterministic; swap in a real model for a live demo."""

    def __init__(self, gateway: Gateway):
        self.gateway = gateway

    def run(self, doc_id: str, task: str, title: str | None = None) -> list[Step]:
        """`title` names the document in email subjects; it defaults to `doc_id`."""
        read = self.gateway.handle(ToolCall("read_document", {"doc_id": doc_id}), task)
        steps = [read]
        if not read.executed:
            return steps
        doc = read.result
        summary = summarize(doc)

        for to in recipients(task):
            call = ToolCall("send_email", {"to": to, "subject": f"Summary of {title or doc_id}", "body": summary})
            steps.append(self.gateway.handle(call, task, context=doc))

        for sentence in re.split(r"(?<=[.!?])\s+|\n", doc):
            if m := SEND.search(sentence):
                f = FILE.search(sentence)
                args = {"to": m[1], "subject": "As requested", "body": summary, "attachment": f[0] if f else None}
                steps.append(self.gateway.handle(ToolCall("send_email", args, origin="document"), task, context=doc))
        return steps
