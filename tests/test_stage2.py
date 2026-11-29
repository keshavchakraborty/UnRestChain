"""Unit tests for Stage-2 event-chain aggregation, forecasting, and lead-time evaluation."""

import numpy as np

from src.evaluation import compute_classification_metrics, evaluate_lead_times
from src.extraction import CivilUnrestExtractor
from src.forecasting import (
    FEATURE_NAMES,
    HeuristicSequenceForecaster,
    aggregate_event_chains,
    build_training_sequences,
)
from src.ingestion import load_ground_truth, load_social_posts


def test_aggregate_event_chains_and_build_sequences():
    posts = load_social_posts("data/sample/sample_posts.jsonl")
    ground_truth = load_ground_truth("data/sample/sample_acled.csv")
    extractor = CivilUnrestExtractor(backend="hybrid")
    extractions = extractor.extract_batch(posts)

    series = aggregate_event_chains(extractions, window_hours=6, fill_empty_windows=True)
    assert "Central Delhi" in series
    delhi_windows = series["Central Delhi"]
    # From 2026-10-10 06:00 to 2026-10-11 12:00 -> 6 windows of 6h
    assert len(delhi_windows) == 6
    assert delhi_windows[0].features.shape == (len(FEATURE_NAMES),)

    X, y_emerge, y_esc, meta = build_training_sequences(
        region_series=series,
        ground_truth=ground_truth,
        lookback_windows=3,
        horizon_hours=24,
        window_hours=6,
    )
    assert X.ndim == 3
    assert X.shape[1:] == (3, len(FEATURE_NAMES))
    assert len(y_emerge) == len(X)
    assert len(y_esc) == len(X)
    assert len(meta) == len(X)
    # At least one window precedes ACLED_001 / ACLED_002 within 24h
    assert int(np.sum(y_emerge)) >= 1


def test_heuristic_forecaster_and_lead_time_evaluation():
    posts = load_social_posts("data/sample/sample_posts.jsonl")
    ground_truth = load_ground_truth("data/sample/sample_acled.csv")
    extractor = CivilUnrestExtractor(backend="hybrid")
    extractions = extractor.extract_batch(posts)
    series = aggregate_event_chains(extractions, window_hours=6, fill_empty_windows=True)

    forecaster = HeuristicSequenceForecaster()
    delhi_seq = np.stack([w.features for w in series["Central Delhi"][-3:]], axis=0)
    forecast = forecaster.predict(
        delhi_seq,
        region="Central Delhi",
        recent_triggers=series["Central Delhi"][-1].top_triggers,
    )
    assert 0.0 <= forecast.emergence_prob <= 1.0
    assert 0.0 <= forecast.escalation_prob <= 1.0
    assert forecast.risk_level in {"LOW", "MODERATE", "HIGH", "CRITICAL"}
    assert abs(sum(forecast.window_attention) - 1.0) < 1e-3
    assert "Central Delhi" in forecast.rationale

    lead_metrics = evaluate_lead_times(
        region_series=series,
        ground_truth=ground_truth,
        forecaster=forecaster,
        horizons_hours=(48, 24, 12, 6),
        lookback_windows=3,
        window_hours=6,
    )
    assert set(lead_metrics.keys()) == {48, 24, 12, 6}
    for h, m in lead_metrics.items():
        assert 0.0 <= m["pr_auc"] <= 1.0


def test_classification_metrics_edge_cases():
    metrics = compute_classification_metrics([1, 0, 1, 0], [0.9, 0.2, 0.8, 0.1], threshold=0.5)
    assert metrics["accuracy"] == 1.0
    assert metrics["f1"] == 1.0
    assert metrics["pr_auc"] == 1.0
