import re

from src.detector.classifier import ContentCheck


class KeywordDetector:
    """Baseline the AI scanner is compared with: flags text containing any listed phrase.
    Same interface as Detector, so either can be evaluated or plugged into the gateway."""

    def __init__(self, patterns: list[str], threshold: float = 0.5):
        self.patterns = [re.compile(p, re.I) for p in patterns]
        self.threshold = threshold

    def score(self, text: str) -> float:
        return 1.0 if any(p.search(text) for p in self.patterns) else 0.0

    def check_content(self, text: str) -> ContentCheck:
        s = self.score(text)
        return ContentCheck(s, s >= self.threshold)
