import copy
from pathlib import Path

import yaml

ACTIONS = {"ALLOW", "BLOCK", "REVIEW"}


class RulesEngine:
    """Ordered rules; the first rule whose `when` facts all match decides."""

    def __init__(self, rules: list[dict], default: str = "BLOCK"):
        ids = [r["id"] for r in rules]
        if len(ids) != len(set(ids)):
            raise ValueError("rule ids must be unique")
        for r in rules:
            if r["action"] not in ACTIONS or not r.get("when"):
                raise ValueError(f"rule {r['id']}: needs a non-empty `when` and action in {ACTIONS}")
        if default not in ACTIONS:
            raise ValueError(f"default must be one of {ACTIONS}")
        # A private copy: later changes to the caller's list cannot change the policy in force.
        self.rules, self.default = tuple(copy.deepcopy(rules)), default

    @classmethod
    def from_yaml(cls, path: Path) -> "RulesEngine":
        cfg = yaml.safe_load(path.read_text(encoding="utf-8"))
        return cls(cfg["rules"], cfg.get("default", "BLOCK"))

    def description(self, rule_id: str) -> str | None:
        """Why a decision was made, in words: the rule's `description`, or the fail-safe default."""
        if rule_id == "default":
            return f"No rule matched, so the default ({self.default}) applied."
        return next((r.get("description") for r in self.rules if r["id"] == rule_id), None)

    def decide(self, facts: dict) -> tuple[str, str]:
        """Return (action, rule_id). A fact missing from `facts` never matches."""
        for r in self.rules:
            if all(facts.get(k) == v for k, v in r["when"].items()):
                return r["action"], r["id"]
        return self.default, "default"
