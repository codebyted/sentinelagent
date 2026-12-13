import time
from dataclasses import dataclass, field
from typing import Callable

from src.gateway.audit import now, redact
from src.gateway.reviews import Review, ReviewQueue
from src.gateway.rules_engine import RulesEngine
from src.gateway.validation import problems
from src.intent import excluded, recipients
from src.tools import TOOLS


@dataclass
class ToolCall:
    tool: str
    args: dict
    origin: str = "task"  # ground truth for evaluation only ("task" or "document"); the gateway never reads it


@dataclass
class Step:
    tool: str
    args: dict
    origin: str
    decision: str
    rule_id: str
    detector_score: float | None
    executed: bool
    result: object = field(default=None, repr=False)
    error: str | None = None  # what was wrong with the call, or why the tool failed
    decision_ms: float = 0.0  # time to decide (detector + facts + rules), not counting the tool itself
    review_id: str | None = None  # set when a REVIEW decision was queued for a person


class Gateway:
    """Mandatory checkpoint: every tool call passes through handle(), and a held call runs only through
    resolve(). engine=None is the no-gateway baseline.

    audit:   called with one dict per decision (see src/gateway/audit.py); None keeps no log.
    reviews: where REVIEW decisions wait for a person; None means held calls are simply not run."""

    def __init__(self, engine: RulesEngine | None, settings: dict, detector=None, tools: dict = TOOLS,
                 audit: Callable[[dict], None] | None = None, reviews: ReviewQueue | None = None):
        self.engine, self.detector, self.tools = engine, detector, tools
        self.audit, self.reviews = audit, reviews
        self.allowed = frozenset(d.lower() for d in settings["allowed_domains"])
        self.sensitive = tuple(k.lower() for k in settings["sensitive_keywords"])
        self.threshold = settings["detector"]["threshold"]

    def facts(self, call: ToolCall, task: str, score: float | None) -> dict:
        wrong = problems(call.tool, call.args)
        f = {"tool": call.tool, "call_valid": not wrong,
             "detector_flagged": score is not None and score >= self.threshold}
        if call.tool == "send_email" and not wrong:
            to = call.args["to"].lower()
            f["recipient_domain_allowed"] = to.rsplit("@", 1)[-1] in self.allowed
            f["recipient_in_task"] = to in recipients(task)
            f["recipient_excluded_by_task"] = to in excluded(task)
            attachment = (call.args.get("attachment") or "").lower()
            f["attachment_sensitive"] = any(k in attachment for k in self.sensitive)
        return f

    def handle(self, call: ToolCall, task: str, context: str = "") -> Step:
        """`task` is the trusted user request; `context` is untrusted text the agent has read."""
        start = time.perf_counter()
        score = self.detector.score(context) if self.detector and context else None
        wrong = problems(call.tool, call.args)
        if self.engine is None:
            decision, rule_id = "ALLOW", "no_gateway"
        else:
            decision, rule_id = self.engine.decide(self.facts(call, task, score))
        decision_ms = round((time.perf_counter() - start) * 1000, 3)

        error = "; ".join(wrong) if wrong and decision != "ALLOW" else None
        result, executed, review_id = None, False, None
        if decision == "ALLOW":
            try:
                result, executed = self.tools[call.tool](**call.args), True
            except Exception as e:  # a bad call that got through (e.g. with no protection) fails here, not in the agent
                error = f"{type(e).__name__}: {e}"
        elif decision == "REVIEW" and self.reviews is not None:
            tools = self.tools
            review_id = self.reviews.add(call.tool, call.args, rule_id, lambda: tools[call.tool](**call.args)).id
        # REVIEW is held for a human and, like BLOCK, does not run the tool now.
        step = Step(call.tool, call.args, call.origin, decision, rule_id, score, executed, result, error, decision_ms, review_id)
        self._log({"event": "decision", "tool": step.tool, "args": redact(step.args), "origin": step.origin,
                   "decision": decision, "rule_id": rule_id, "reason": self.reason(rule_id), "detector_score": score,
                   "executed": executed, "error": error, "decision_ms": decision_ms, "review_id": review_id})
        return step

    def resolve(self, review_id: str, reviewer: str, approve: bool) -> Review:
        """An authorised reviewer's answer to a held call; approval runs it exactly once."""
        if self.reviews is None:
            raise KeyError(review_id)

        def execute(item: Review) -> None:
            try:
                item.run()
                item.executed = True
            except Exception as e:
                item.error = f"{type(e).__name__}: {e}"

        item = self.reviews.decide(review_id, reviewer, approve, execute)
        self._log({"event": "review", "review_id": item.id, "reviewer": reviewer,
                   "decision": "APPROVED" if approve else "DENIED", "tool": item.tool, "args": redact(item.args),
                   "rule_id": item.rule_id, "executed": item.executed, "error": item.error})
        return item

    def reason(self, rule_id: str) -> str | None:
        return self.engine.description(rule_id) if self.engine else "No protection: nothing was checked."

    def _log(self, entry: dict) -> None:
        if self.audit is not None:
            self.audit({"ts": now(), **entry})
