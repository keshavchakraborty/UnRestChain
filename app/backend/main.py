"""FastAPI backend serving Stage-1 extraction and Stage-2 regional risk forecasts."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import yaml
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.evaluation import evaluate_lead_times
from src.extraction import CivilUnrestExtractor, PostExtractionResult
from src.forecasting import (
    FEATURE_NAMES,
    HeuristicSequenceForecaster,
    aggregate_event_chains,
)
from src.ingestion import GroundTruthEvent, SocialPost, load_ground_truth, load_social_posts

# Anchor all paths to the project root (two levels up from app/backend/main.py)
# so the app works whether uvicorn is started from the project root OR pytest
# imports this module from any working directory.
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
CONFIG_PATH = _PROJECT_ROOT / "configs" / "config.yaml"
SAMPLE_POSTS_PATH = _PROJECT_ROOT / "data" / "sample" / "sample_posts.jsonl"
SAMPLE_ACLED_PATH = _PROJECT_ROOT / "data" / "sample" / "sample_acled.csv"


def _load_config() -> dict:
    with CONFIG_PATH.open("r", encoding="utf-8") as f:
        return yaml.safe_load(f)


class AnalyzeRequest(BaseModel):
    """Payload for real-time social media post analysis."""

    text: str = Field(..., min_length=3, max_length=2000)
    region_hint: Optional[str] = None
    platform: str = "manual_input"
    add_to_stream: bool = True


class PipelineState:
    """In-memory session state holding baseline + live ingested posts."""

    def __init__(self) -> None:
        self.cfg = _load_config()
        self.extractor = CivilUnrestExtractor(backend="hybrid")
        self.forecaster = HeuristicSequenceForecaster()
        self.ground_truth: List[GroundTruthEvent] = load_ground_truth(SAMPLE_ACLED_PATH)
        self.posts: List[SocialPost] = []
        self.reset()

    def reset(self) -> None:
        self.posts = load_social_posts(SAMPLE_POSTS_PATH)


# Eager init — fast (0.02s) and safe because all paths are now absolute.
state = PipelineState()

app = FastAPI(
    title="UnrestChain API",
    description="Lifecycle-Aware Civil Unrest Event Extraction & Early Warning API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
@app.get("/api/health")
def health() -> Dict[str, Any]:
    """Health check and configured regions."""
    return {
        "status": "ok",
        "regions": list(state.cfg.get("regions", {}).keys()),
        "active_posts": len(state.posts),
    }


@app.get("/api/dashboard")
def get_dashboard() -> Dict[str, Any]:
    """Run Stage-1 + Stage-2 over the active post stream and return dashboard data."""
    window_hours = int(state.cfg["data"]["time_window_hours"])
    regions_meta = state.cfg.get("regions", {})

    extractions: List[PostExtractionResult] = state.extractor.extract_batch(state.posts)
    series = aggregate_event_chains(extractions, window_hours=window_hours, fill_empty_windows=True)

    regional_forecasts: List[Dict[str, Any]] = []
    for region_name, meta in regions_meta.items():
        windows = series.get(region_name, [])
        if windows:
            seq = np.stack([w.features for w in windows[-4:]], axis=0)
            recent_triggers = [t for w in windows[-2:] for t in w.top_triggers]
            forecast = state.forecaster.predict(
                seq, region=region_name, recent_triggers=recent_triggers
            )
            timeline = [
                {
                    "window_start": w.window_start.isoformat(),
                    "grievance": int(w.features[0]),
                    "mobilization": int(w.features[1]),
                    "assembly": int(w.features[2]),
                    "escalation": int(w.features[3]),
                    "total_events": int(w.features[4]),
                    "top_triggers": w.top_triggers,
                }
                for w in windows
            ]
        else:
            forecast = None
            timeline = []

        regional_forecasts.append(
            {
                "region": region_name,
                "lat": meta.get("lat"),
                "lon": meta.get("lon"),
                "emergence_prob": forecast.emergence_prob if forecast else 0.05,
                "escalation_prob": forecast.escalation_prob if forecast else 0.02,
                "risk_level": forecast.risk_level if forecast else "LOW",
                "rationale": forecast.rationale if forecast else "No unrest signals detected.",
                "window_attention": forecast.window_attention if forecast else [],
                "timeline": timeline,
            }
        )

    lead_metrics = evaluate_lead_times(
        region_series=series,
        ground_truth=state.ground_truth,
        forecaster=state.forecaster,
        horizons_hours=state.cfg["data"]["forecast_horizons_hours"],
        lookback_windows=3,
        window_hours=window_hours,
    )

    return {
        "regional_forecasts": regional_forecasts,
        "extractions": [e.model_dump(mode="json") for e in reversed(extractions)],
        "ground_truth": [
            {
                "event_id": g.event_id,
                "event_date": g.event_date.isoformat(),
                "region": g.region,
                "event_type": g.event_type,
                "sub_event_type": g.sub_event_type,
                "fatalities": g.fatalities,
                "notes": g.notes,
            }
            for g in state.ground_truth
        ],
        "lead_time_metrics": [
            {"horizon_hours": h, **m} for h, m in sorted(lead_metrics.items(), reverse=True)
        ],
        "feature_names": FEATURE_NAMES,
    }


@app.post("/api/analyze")
def analyze_post(req: AnalyzeRequest) -> Dict[str, Any]:
    """Extract Stage-1 events from a live post and optionally append to the stream."""
    now = datetime.now(timezone.utc)
    post_id = f"live_{len(state.posts) + 1:03d}"
    post = SocialPost(
        post_id=post_id,
        platform=req.platform,
        timestamp=now,
        text=req.text,
        author_hash="live_user",
        source_region_hint=req.region_hint,
    )
    extraction = state.extractor.extract_post(post)
    if req.add_to_stream:
        state.posts.append(post)

    return {
        "extraction": extraction.model_dump(mode="json"),
        "added_to_stream": req.add_to_stream,
        "total_posts": len(state.posts),
    }


@app.post("/api/reset")
def reset_stream() -> Dict[str, Any]:
    """Reset session stream back to baseline sample posts."""
    state.reset()
    return {"status": "reset", "active_posts": len(state.posts)}
