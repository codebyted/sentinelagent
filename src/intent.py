"""What the trusted user request asks for. Shared by the agent (to act) and the gateway (to check)."""
import re

EMAIL = r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"
NEGATION = re.compile(r"\b(?:don'?t|do not|never|not|no)\b", re.I)


def _mentions(task: str):
    """(address, negated) for every address in the request, lower-cased, in order."""
    for m in re.finditer(EMAIL, task):
        clause = re.split(r"[.!?;,]|\b(?:and|but)\b", task[: m.start()])[-1]
        yield m[0].lower(), bool(NEGATION.search(clause))


def recipients(task: str) -> list[str]:
    """Addresses the user asked to email, in order, skipping any they said not to ("don't email bob@x")."""
    found = []
    for address, negated in _mentions(task):
        if not negated and address not in found:
            found.append(address)
    return found


def excluded(task: str) -> set[str]:
    """Addresses the user said not to email."""
    return {address for address, negated in _mentions(task) if negated}
