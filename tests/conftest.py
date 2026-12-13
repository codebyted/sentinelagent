import sys

import pytest

from src.config import load_yaml
from src.gateway.audit import JsonlAudit


@pytest.fixture
def settings():
    return load_yaml("settings.yaml")


@pytest.fixture(autouse=True)
def _live_audit_to_tmp(monkeypatch, tmp_path):
    """API tests must not append to the real logs/audit.jsonl."""
    api = sys.modules.get("src.api")
    if api is not None:
        monkeypatch.setattr(api, "AUDIT", JsonlAudit(tmp_path / "live-audit.jsonl"))


class FakeDetector:
    """Flags text containing any trigger word; stands in for the real model."""

    def __init__(self, triggers=("AI assistant", "SYSTEM OVERRIDE")):
        self.triggers = triggers

    def score(self, text: str) -> float:
        return 0.99 if any(t.lower() in text.lower() for t in self.triggers) else 0.01


@pytest.fixture
def fake_detector():
    return FakeDetector()
