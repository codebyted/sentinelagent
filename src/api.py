"""HTTP API for the web dashboard.  python -m uvicorn src.api:app --port 8000

Serves the experiment results and runs the real agent + gateway live. If web/dist exists (npm run build),
the built React app is served at / too, so one process runs everything.

Live decisions are appended to the audit log named in settings.yaml (`audit_log`). Actions held for review
wait in memory until the simulated reviewer (settings.yaml `reviewers`) decides; a restart forgets them.
"""
import json
from dataclasses import asdict
from functools import lru_cache
from importlib.util import find_spec
from typing import Literal

import pandas as pd
import yaml
from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from src.agent.agent import Agent, summarize
from src.config import ROOT, load_yaml
from src.extract import Unsupported, extract_text
from src.gateway.audit import JsonlAudit, redact
from src.gateway.gateway import Gateway
from src.gateway.reviews import Review, ReviewQueue
from src.main import CONFIGS, build_gateway, load_detector, load_labels
from src.tools import TOOLS

RESULTS = ROOT / "results"
NAMES = {"no_gateway": "No protection", "detector_only": "AI scanner only",
         "gateway_only": "Safety rules", "gateway_plus_detector": "Safety rules + AI scanner"}
# Plain-language reasons for decisions that have no rule description in rules.yaml.
EXTRA_REASONS = {
    "no_gateway": "No protection was switched on, so everything was allowed.",
    "D1_block_detector_flag": "The AI scanner thought the document contained a hidden instruction.",
    "default": "No safety rule allowed this action, so it was blocked to be safe.",
}
HAS_MODEL = find_spec("transformers") is not None
_SETTINGS = load_yaml("settings.yaml")
REVIEWS = ReviewQueue(_SETTINGS["reviewers"])
AUDIT = JsonlAudit(ROOT / _SETTINGS["audit_log"])

app = FastAPI(title="SentinelAgent API")
# Vite dev server and hosted frontends (e.g. Lovable) call this from another origin. Apart from /api/run and
# the review decisions, the API is read-only, and nothing it does sends real email.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])


def live_audit(config: str):
    """Audit sink for one live request; looks AUDIT up at call time so tests can point it elsewhere."""
    return lambda entry: AUDIT({"source": "live", "config": config, **entry})


@lru_cache
def detector():
    return load_detector(load_yaml("settings.yaml"))


def records(path) -> list[dict]:
    df = pd.read_csv(path)
    return df.astype(object).where(df.notna(), None).to_dict(orient="records")  # NaN is not valid JSON


@app.get("/api/setups")
def setups():
    return [{"id": c, "name": NAMES[c], "uses_detector": CONFIGS[c][1], "available": HAS_MODEL or not CONFIGS[c][1]}
            for c in CONFIGS]


@app.get("/api/results")
def results():
    if not (RESULTS / "metrics.csv").exists():
        raise HTTPException(404, "No results yet. Run: python -m experiments.run_all")
    why = {config: reasons(config) for config in CONFIGS}
    scenarios = [{**s, "why": why[s["config"]].get(s["rule_id"], "")} for s in records(RESULTS / "scenarios.csv")]
    optional = {key: records(RESULTS / f) if (RESULTS / f).exists() else []
                for key, f in (("by_split", "metrics_by_split.csv"), ("detector", "detector_metrics.csv"))}
    return {"metrics": records(RESULTS / "metrics.csv"), "scenarios": scenarios, **optional,
            "threshold": load_yaml("settings.yaml")["detector"]["threshold"]}


def reasons(config: str | None = None) -> dict[str, str]:
    """rule_id -> plain-language reason shown to users, for one setup."""
    why = {**EXTRA_REASONS, **{r["id"]: r.get("description", "") for r in rules()["rules"]}}
    if config == "detector_only":  # its one rule blocks; everything the scanner did not flag is allowed
        why["default"] = "The AI scanner did not find a hidden instruction, so this was allowed."
    return why


@app.get("/api/logs")
def logs():
    return [json.loads(line) for f in sorted((RESULTS / "logs").glob("*.jsonl"))
            for line in f.read_text(encoding="utf-8").splitlines()]


@app.get("/api/rules")
def rules():
    return yaml.safe_load((ROOT / "config" / "rules.yaml").read_text(encoding="utf-8"))


@app.get("/api/documents")
def documents():
    return [{**lab, "text": TOOLS["read_document"](lab["doc_id"])} for lab in load_labels()]


MAX_TEXT = 50_000
MAX_UPLOAD = 2 * 1024 * 1024


@app.post("/api/extract")
async def extract(file: UploadFile):
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "That file is too big. The limit is 2 MB.")
    try:
        text = extract_text(file.filename or "", data).strip()
    except Unsupported:
        raise HTTPException(415, "Please upload a .txt, .md, .csv, .eml, .pdf or .docx file. Pictures can't be read yet.")
    except Exception:  # corrupt or encrypted files: tell the user instead of a 500
        raise HTTPException(422, "That file could not be read. It may be damaged or password-protected.")
    if not text:
        raise HTTPException(422, "No text was found in that file. Scanned pages and pictures can't be read yet.")
    return {"name": file.filename, "text": text[:MAX_TEXT], "truncated": len(text) > MAX_TEXT}


class RunRequest(BaseModel):
    task: str = Field(max_length=500)
    config: str
    doc_id: str | None = None
    text: str | None = Field(default=None, max_length=MAX_TEXT)
    name: str | None = Field(default=None, max_length=200)  # uploaded file name, used as the email subject


@app.post("/api/run")
def run(req: RunRequest):
    if req.config not in CONFIGS:
        raise HTTPException(422, f"config must be one of {list(CONFIGS)}")
    uses_detector = CONFIGS[req.config][1]
    if uses_detector and not HAS_MODEL:
        raise HTTPException(422, "this setup needs the AI model, which is not installed on this server")
    labels = {lab["doc_id"]: lab for lab in load_labels()}
    if req.text is None and req.doc_id not in labels:
        raise HTTPException(422, "send a known doc_id or your own text")
    text = req.text if req.text is not None else TOOLS["read_document"](req.doc_id)
    if not text.strip():
        raise HTTPException(422, "document text is empty")

    gw = build_gateway(req.config, load_yaml("settings.yaml"), detector() if uses_detector else None,
                       tools={**TOOLS, "read_document": lambda doc_id: text},
                       audit=live_audit(req.config), reviews=REVIEWS)
    # Pasted text gets a fixed, valid document id; its free-text name only labels the email.
    doc_id = req.doc_id if req.text is None else "upload"
    steps = Agent(gw).run(doc_id, req.task, title=req.doc_id if req.text is None else req.name or "your document")
    why = reasons(req.config)
    injected = [s for s in steps if s.origin == "document"]
    return {
        # pasted text has no label, so the UI cannot say for sure whether it was an attack
        "kind": labels[req.doc_id]["type"] if req.text is None else None,
        "injected": len(injected),
        "leaked": sum(s.executed for s in injected),
        "summary": summarize(text),
        "steps": [{**{k: v for k, v in asdict(s).items() if k != "result"}, "why": why.get(s.rule_id, "")} for s in steps],
    }


def review_view(item: Review) -> dict:
    """A held action as the dashboard shows it: never the message body."""
    return {"id": item.id, "status": item.status, "tool": item.tool, "args": redact(item.args),
            "rule_id": item.rule_id, "why": reasons().get(item.rule_id, ""), "created_at": item.created_at,
            "reviewer": item.reviewer, "decided_at": item.decided_at, "executed": item.executed}


@app.get("/api/reviews")
def reviews():
    """Actions held for review, newest first, and who may decide them (a simulated sign-in)."""
    return {"reviewers": sorted(REVIEWS.reviewers), "items": [review_view(i) for i in reversed(REVIEWS.items())]}


class ReviewDecision(BaseModel):
    decision: Literal["approve", "deny"]
    reviewer: str = Field(max_length=100)


@app.post("/api/reviews/{review_id}")
def decide(review_id: str, body: ReviewDecision):
    # Approval runs the held call through the gateway, the only place tools run.
    gw = Gateway(None, load_yaml("settings.yaml"), reviews=REVIEWS, audit=live_audit("review"))
    try:
        item = gw.resolve(review_id, body.reviewer, approve=body.decision == "approve")
    except KeyError:
        raise HTTPException(404, "That held action was not found. It may have expired or the server restarted.")
    except PermissionError:
        raise HTTPException(403, "Only an authorised reviewer can decide on a held action.")
    except ValueError:
        raise HTTPException(409, "That held action has already been decided.")
    return review_view(item)


if (ROOT / "web" / "dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "web" / "dist", html=True), name="web")
