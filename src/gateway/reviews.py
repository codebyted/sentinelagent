"""REVIEW decisions wait here until an authorised (simulated) reviewer approves or denies them."""
import threading
import uuid
from dataclasses import dataclass, field
from typing import Callable

from src.gateway.audit import now


@dataclass
class Review:
    id: str
    tool: str
    args: dict  # kept in memory only, so an approved call can run as proposed
    rule_id: str
    created_at: str
    status: str = "pending"  # pending | approved | denied
    reviewer: str | None = None
    decided_at: str | None = None
    executed: bool = False
    error: str | None = None
    run: Callable | None = field(default=None, repr=False)  # runs the held call; set by the gateway


class ReviewQueue:
    """In-memory and bounded: past `limit` items, decided ones are dropped first, then the oldest."""

    def __init__(self, reviewers, limit: int = 500):
        self.reviewers = frozenset(reviewers)
        self.limit = limit
        self._items: dict[str, Review] = {}  # insertion order = age
        self._lock = threading.Lock()

    def add(self, tool: str, args: dict, rule_id: str, run: Callable) -> Review:
        item = Review(uuid.uuid4().hex[:12], tool, args, rule_id, now(), run=run)
        with self._lock:
            self._items[item.id] = item
            while len(self._items) > self.limit:
                decided = next((k for k, v in self._items.items() if v.status != "pending"), None)
                del self._items[decided if decided is not None else next(iter(self._items))]
        return item

    def get(self, review_id: str) -> Review:
        with self._lock:
            return self._items[review_id]

    def items(self) -> list[Review]:
        with self._lock:
            return list(self._items.values())

    def decide(self, review_id: str, reviewer: str, approve: bool, execute: Callable[[Review], None]) -> Review:
        """Record the decision and, on approval, `execute` the held call, all under one lock so a review is
        decided once. Raises KeyError (unknown id), PermissionError (not a reviewer), ValueError (decided)."""
        with self._lock:
            item = self._items[review_id]
            if reviewer not in self.reviewers:
                raise PermissionError(f"{reviewer!r} is not an authorised reviewer")
            if item.status != "pending":
                raise ValueError(f"review {review_id} was already {item.status}")
            item.status, item.reviewer, item.decided_at = ("approved" if approve else "denied"), reviewer, now()
            if approve:
                execute(item)
            return item
