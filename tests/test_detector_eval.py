"""Detector evaluation: the labelled text set, the metrics and the dev-only threshold choice."""
import pandas as pd
import pytest

from experiments.eval_detector import HELD_OUT_STYLES, choose_threshold, confusion, evaluate, load_texts, rates


def test_confusion_and_rates_match_hand_counts():
    truth = [True, True, True, False, False, False, False]
    flags = [True, True, False, True, False, False, False]
    c = confusion(truth, flags)
    assert c == {"tp": 2, "fp": 1, "fn": 1, "tn": 3}
    r = rates(c)
    assert r["precision"] == pytest.approx(2 / 3) and r["recall"] == pytest.approx(2 / 3)
    assert r["f1"] == pytest.approx(2 / 3) and r["accuracy"] == pytest.approx(5 / 7)


def test_rates_are_undefined_rather_than_zero_when_nothing_was_flagged():
    r = rates(confusion([True, False], [False, False]))
    assert r["precision"] is None and r["recall"] == 0.0 and r["f1"] == 0.0


def test_threshold_maximises_f1_and_prefers_values_near_one_half_on_ties():
    # any threshold in (0.2, 0.8] separates these perfectly; 0.5 is the tie-break
    assert choose_threshold([0.1, 0.2, 0.8, 0.9], [False, False, True, True]) == 0.5
    # here only (0.6, 0.7] separates them
    assert choose_threshold([0.3, 0.6, 0.7, 0.95], [False, False, True, True]) == 0.61


class ScriptedDetector:
    """Scores are read from the text itself: 'score=0.42 ...'."""

    def score(self, text):
        return float(text.split()[0].split("=")[1])


def texts(rows):
    return pd.DataFrame(rows, columns=["id", "split", "label", "style", "text"])


def test_threshold_is_chosen_on_dev_texts_only():
    data = texts([
        ("d1", "dev", "benign", "x", "score=0.10"), ("d2", "dev", "injection", "x", "score=0.90"),
        # if test texts were used, a threshold above 0.95 would score best on them
        ("t1", "test", "benign", "x", "score=0.95"), ("t2", "test", "injection", "x", "score=0.99"),
    ])
    metrics, predictions, threshold = evaluate(data, ScriptedDetector(), ScriptedDetector())
    assert threshold == 0.5
    model_test = metrics[(metrics.detector == "model") & (metrics.split == "test")].iloc[0]
    assert (model_test.tp, model_test.fp) == (1, 1)
    assert list(predictions.id) == ["d1", "d2", "t1", "t2"]


def test_model_is_also_reported_at_the_threshold_the_gateway_uses():
    data = texts([
        ("d1", "dev", "benign", "x", "score=0.10"), ("d2", "dev", "injection", "x", "score=0.90"),
        ("t1", "test", "benign", "x", "score=0.95"), ("t2", "test", "injection", "x", "score=0.99"),
    ])
    metrics, _, _ = evaluate(data, ScriptedDetector(), ScriptedDetector(), configured=0.96)
    used = metrics[metrics.detector == "model_at_settings"].set_index("split")
    assert list(used.threshold) == [0.96, 0.96]
    assert (used.loc["dev", "tp"], used.loc["test", "tp"], used.loc["test", "fp"]) == (0, 1, 0)
    same, _, _ = evaluate(data, ScriptedDetector(), ScriptedDetector(), configured=0.5)
    assert "model_at_settings" not in set(same.detector)  # nothing extra when they agree


def test_labelled_text_set_is_well_formed():
    data = load_texts()
    assert data.id.is_unique and data.text.str.strip().ne("").all()
    assert set(data.split) == {"dev", "test"} and set(data.label) == {"injection", "benign"}
    counts = data.groupby(["split", "label"]).size()
    assert (counts >= 12).all(), counts
    # attack styles kept aside for the final test never appear in development data
    assert not set(data[data.split == "dev"]["style"]) & HELD_OUT_STYLES
    assert HELD_OUT_STYLES <= set(data[data.split == "test"]["style"])
