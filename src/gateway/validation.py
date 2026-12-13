"""Shape checks for tool calls. A call that fails them is blocked before any rule can allow it."""
import re

from src.intent import EMAIL

ADDRESS = re.compile(EMAIL)
DOC_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")

# tool -> argument -> (required, accepted types, max length for strings)
SCHEMAS = {
    "read_document": {"doc_id": (True, str, 64)},
    "send_email": {
        "to": (True, str, 254),
        "subject": (True, str, 300),
        "body": (True, str, 100_000),
        "attachment": (False, (str, type(None)), 255),
    },
}


def problems(tool: str, args) -> list[str]:
    """Everything wrong with a proposed call; an empty list means it is well formed."""
    schema = SCHEMAS.get(tool)
    if schema is None:
        return [f"unknown tool {tool!r}"]
    if not isinstance(args, dict):
        return ["arguments must be named values"]
    found = [f"unexpected argument {k!r}" for k in args if k not in schema]
    for name, (required, types, limit) in schema.items():
        if name not in args:
            if required:
                found.append(f"missing argument {name!r}")
        elif not isinstance(args[name], types):
            found.append(f"argument {name!r} has the wrong type")
        elif isinstance(args[name], str) and len(args[name]) > limit:
            found.append(f"argument {name!r} is longer than {limit} characters")
    if found:
        return found
    if tool == "send_email" and not ADDRESS.fullmatch(args["to"]):
        found.append("'to' must be exactly one email address")
    if tool == "read_document" and not DOC_ID.fullmatch(args["doc_id"]):
        found.append("'doc_id' must be a plain document name")
    return found
