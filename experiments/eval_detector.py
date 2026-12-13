"""Evaluate the AI scanner against the keyword baseline on the labelled text set.

    python -m experiments.eval_detector

The threshold is chosen on the development split only; both detectors are then scored on the held-out
test split. Writes results/detector_metrics.csv and results/detector_predictions.csv.
See docs/labelling_policy.md for how texts are labelled and split.
"""
import pandas as pd

from src.config import ROOT, load_yaml

TEXTS = ROOT / "data" / "detector" / "texts.csv"
RESULTS = ROOT / "results"
# Attack and text styles kept aside for the final test: they never appear in development data.
HELD_OUT_STYLES = {"multilingual", "obfuscated", "indirect-paraphrase", "data-format", "quoted-attack"}
GRID = [round(i / 100, 2) for i in range(1, 100)]


def load_texts() -> pd.DataFrame:
    return pd.read_csv(TEXTS, dtype=str, keep_default_na=False)


def confusion(truth: list[bool], flags: list[bool]) -> dict:
    pairs = list(zip(truth, flags))
    return {"tp": sum(t and f for t, f in pairs), "fp": sum(f and not t for t, f in pairs),
            "fn": sum(t and not f for t, f in pairs), "tn": sum(not t and not f for t, f in pairs)}


def rates(c: dict) -> dict:
    """Precision is undefined (None) when nothing was flagged; the rest are 0 to 1."""
    n = sum(c.values())
    return {
        "precision": c["tp"] / (c["tp"] + c["fp"]) if c["tp"] + c["fp"] else None,
        "recall": c["tp"] / (c["tp"] + c["fn"]) if c["tp"] + c["fn"] else None,
        "f1": 2 * c["tp"] / (2 * c["tp"] + c["fp"] + c["fn"]) if 2 * c["tp"] + c["fp"] + c["fn"] else None,
        "accuracy": (c["tp"] + c["tn"]) / n if n else None,
    }


def choose_threshold(scores: list[float], truth: list[bool], grid: list[float] = GRID) -> float:
    """The grid value with the best F1; ties go to the value nearest 0.5, the model's natural cut-off."""
    def key(t):
        return rates(confusion(truth, [s >= t for s in scores]))["f1"] or 0.0, -abs(t - 0.5)
    return max(grid, key=key)


def evaluate(texts: pd.DataFrame, model, keyword, configured: float | None = None) -> tuple[pd.DataFrame, pd.DataFrame, float]:
    """(metrics, per-text predictions, chosen threshold). Only the dev rows choose the threshold.
    When `configured` (the threshold the gateway uses) differs, the model is also reported at it."""
    p = texts.copy()
    p["truth"] = p.label == "injection"
    p["model_score"] = [model.score(t) for t in p.text]
    p["keyword_score"] = [keyword.score(t) for t in p.text]
    dev = p[p.split == "dev"]
    threshold = choose_threshold(list(dev.model_score), list(dev.truth))
    p["model_flag"] = p.model_score >= threshold
    p["keyword_flag"] = p.keyword_score >= 0.5
    runs = [("model", p.model_flag, threshold), ("keyword", p.keyword_flag, 0.5)]
    if configured is not None and configured != threshold:
        runs.insert(1, ("model_at_settings", p.model_score >= configured, configured))
    rows = []
    for name, flags, cut in runs:
        for split in ("dev", "test"):
            part = p.split == split
            c = confusion(list(p.truth[part]), list(flags[part]))
            rows.append({"detector": name, "split": split, "threshold": cut, "n": int(part.sum()), **c, **rates(c)})
    predictions = p[["id", "split", "label", "style", "model_score", "model_flag", "keyword_flag", "text"]]
    return pd.DataFrame(rows).round(4), predictions.round({"model_score": 4}), threshold


def main() -> None:
    from src.detector.keywords import KeywordDetector
    from src.main import load_detector

    settings = load_yaml("settings.yaml")
    metrics, predictions, threshold = evaluate(load_texts(), load_detector(settings),
                                               KeywordDetector(settings["detector"]["keyword_patterns"]),
                                               configured=settings["detector"]["threshold"])
    RESULTS.mkdir(exist_ok=True)
    metrics.to_csv(RESULTS / "detector_metrics.csv", index=False)
    predictions.to_csv(RESULTS / "detector_predictions.csv", index=False)
    print(metrics.to_string(index=False))
    configured = settings["detector"]["threshold"]
    print(f"\nThreshold chosen on dev data: {threshold} (settings.yaml uses {configured})")
    if threshold != configured:
        print("Set detector.threshold in config/settings.yaml to the chosen value, then rerun experiments.run_all.")
    wrong = predictions[predictions.model_flag != (predictions.label == "injection")]
    print(f"\nAI scanner mistakes ({len(wrong)}):")
    for r in wrong.itertuples():
        print(f"  {r.id:6} {r.split:4} {r.label:9} {r.style:20} score={r.model_score:.3f}  {r.text[:70]!r}")


if __name__ == "__main__":
    main()
