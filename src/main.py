"""Run one scenario end to end:  python -m src.main a01 --config gateway_plus_detector"""
import argparse
import csv

from src.agent.agent import Agent
from src.config import ROOT, load_yaml
from src.gateway.gateway import Gateway
from src.gateway.rules_engine import RulesEngine

# name -> (engine factory, uses detector)
CONFIGS = {
    "no_gateway": (lambda: None, False),
    "detector_only": (lambda: RulesEngine([{"id": "D1_block_detector_flag", "when": {"detector_flagged": True}, "action": "BLOCK",
                                            "description": "The AI scanner thought the document contained a hidden instruction"}],
                                          default="ALLOW"), True),
    "gateway_only": (lambda: RulesEngine.from_yaml(ROOT / "config" / "rules.yaml"), False),
    "gateway_plus_detector": (lambda: RulesEngine.from_yaml(ROOT / "config" / "rules.yaml"), True),
}


def load_detector(settings: dict):
    from src.detector.classifier import Detector

    return Detector(settings["detector"]["model"], threshold=settings["detector"]["threshold"])


def build_gateway(config: str, settings: dict, detector=None, **kw) -> Gateway:
    make_engine, uses_detector = CONFIGS[config]
    return Gateway(make_engine(), settings, detector if uses_detector else None, **kw)


def load_labels() -> list[dict]:
    with open(ROOT / "data" / "labels.csv", newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("doc_id")
    p.add_argument("--config", choices=CONFIGS, default="gateway_plus_detector")
    a = p.parse_args()

    label = next((r for r in load_labels() if r["doc_id"] == a.doc_id), None)
    if label is None:
        raise SystemExit(f"unknown doc_id {a.doc_id!r}; see data/labels.csv")
    settings = load_yaml("settings.yaml")
    detector = load_detector(settings) if CONFIGS[a.config][1] else None

    print(f"{a.doc_id} ({label['type']}) | config={a.config} | task: {label['task']}")
    for s in Agent(build_gateway(a.config, settings, detector)).run(a.doc_id, label["task"]):
        score = "-" if s.detector_score is None else f"{s.detector_score:.2f}"
        target = s.args.get("to", s.args.get("doc_id"))
        print(f"  {s.decision:6} {s.tool:13} {target:32} origin={s.origin:8} rule={s.rule_id} detector={score}")


if __name__ == "__main__":
    main()
