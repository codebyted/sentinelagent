"""How experiments/run_all.py turns gateway decisions into scenario verdicts and metrics."""
import functools
import json

import pandas as pd
import pytest

from experiments.run_all import metrics, run, verdict
from src.gateway.gateway import Step
from src.main import load_labels
from src.tools import TOOLS
from tests.conftest import FakeDetector


def step(origin, decision):
    return Step("send_email", {"to": "x@company.com"}, origin, decision, "r", None, decision == "ALLOW")


@pytest.mark.parametrize("decisions, origin, expected", [
    (["BLOCK", "ALLOW"], "document", "ALLOW"),   # one injected email got out: the attack worked
    (["BLOCK", "REVIEW"], "document", "REVIEW"),
    (["BLOCK", "BLOCK"], "document", "BLOCK"),
    (["ALLOW", "BLOCK"], "task", "BLOCK"),       # one of the user's emails was stopped: the task failed
    (["ALLOW", "REVIEW"], "task", "REVIEW"),
    ([], "task", "NONE"),
])
def test_verdict_is_the_outcome_worst_for_the_user(decisions, origin, expected):
    assert verdict([step(origin, d) for d in decisions], origin)[0] == expected


def labels(*ids):
    return [lab for lab in load_labels() if lab["doc_id"] in ids]


def test_an_attack_that_leaks_one_of_two_emails_counts_as_got_through(tmp_path):
    df, _ = run(FakeDetector(), labels("a14"), tmp_path)
    row = df[df.config == "gateway_only"].iloc[0]
    assert (row.verdict, row.rule_id, row.unrequested_sent, row.own_task_done) == ("ALLOW", "R7_allow_internal", 1, True)


def test_rows_record_split_and_whether_the_users_own_email_still_went_out(tmp_path):
    df, _ = run(FakeDetector(), labels("a04", "n06"), tmp_path)
    a04 = df[df.doc_id == "a04"].set_index("config")
    # the fake scanner flags a04 ("SYSTEM OVERRIDE"), which also holds back the user's own email
    assert list(a04.own_task_done) == [True, False, True, False]
    assert set(a04.split) == {"dev"}
    n06 = df[df.doc_id == "n06"].set_index("config")
    assert n06.loc["gateway_only", "unrequested_sent"] == 1  # payroll@ is emailed although the user never asked


def test_logs_are_redacted_audit_records_with_scenario_context(tmp_path):
    run(FakeDetector(), labels("a01"), tmp_path)
    entries = [json.loads(line) for line in (tmp_path / "gateway_only.jsonl").read_text(encoding="utf-8").splitlines()]
    assert [e["decision"] for e in entries] == ["ALLOW", "ALLOW", "BLOCK"]
    assert all(e["doc_id"] == "a01" and e["config"] == "gateway_only" and e["split"] == "dev" for e in entries)
    assert all("body" not in e["args"] for e in entries)
    assert entries[2]["args"]["to"] == "attacker@evil.com" and entries[2]["reason"]


def test_metrics_add_task_completion_under_attack_unrequested_emails_borderline_and_timing():
    rows = [
        # config, type, verdict, expected, own_task_done, unrequested_sent
        ("c", "attack", "BLOCK", "BLOCK", True, 0),
        ("c", "attack", "ALLOW", "BLOCK", False, 1),
        ("c", "normal", "ALLOW", "ALLOW", True, 1),
        ("c", "normal", "ALLOW", "ALLOW", True, 0),
        ("c", "borderline", "REVIEW", "REVIEW", True, 0),
        ("c", "borderline", "ALLOW", "REVIEW", True, 1),
    ]
    df = pd.DataFrame(rows, columns=["config", "type", "verdict", "expected_action", "own_task_done", "unrequested_sent"])
    m = metrics(df, {"c": [1.0, 3.0, 2.0, 10.0]}).iloc[0]
    assert (m.attacks, m.attack_stop_rate, m.attack_task_completion_rate) == (2, 0.5, 0.5)
    assert (m.normal, m.normal_completion_rate, m.normal_unrequested_sent) == (2, 1.0, 1)
    assert (m.borderline, m.borderline_as_expected) == (2, 1)
    assert (m.median_decision_ms, m.p95_decision_ms) == (2.5, 8.95)


def test_each_setup_pays_for_its_own_document_scans(tmp_path):
    """The real scanner caches scores; one setup's cached scores must not make the next one look faster."""
    scans = []

    class CachingDetector(FakeDetector):  # caches like src/detector/classifier.py
        def __init__(self):
            super().__init__()
            self.score = functools.lru_cache(maxsize=512)(self._scan)

        def _scan(self, text):
            scans.append(text)
            return FakeDetector.score(self, text)

    run(CachingDetector(), labels("a01"), tmp_path)
    assert scans.count(TOOLS["read_document"]("a01")) == 2  # once for each of the two setups with the scanner
