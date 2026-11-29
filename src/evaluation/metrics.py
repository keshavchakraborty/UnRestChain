"""Stage-1 extraction and Stage-2 forecasting + lead-time analysis metrics."""

from __future__ import annotations

from typing import Dict, Iterable, List

import numpy as np

from src.forecasting.aggregator import WindowAggregate, build_training_sequences
from src.ingestion.loader import GroundTruthEvent


def compute_classification_metrics(
    y_true: Iterable[int],
    y_prob: Iterable[float],
    threshold: float = 0.5,
) -> Dict[str, float]:
    """Compute Accuracy, Precision, Recall, F1, and PR-AUC for binary predictions."""
    yt = np.asarray(list(y_true), dtype=np.int64)
    yp = np.asarray(list(y_prob), dtype=np.float64)
    if yt.size == 0:
        return {"accuracy": 0.0, "precision": 0.0, "recall": 0.0, "f1": 0.0, "pr_auc": 0.0}

    preds = (yp >= threshold).astype(np.int64)
    tp = int(np.sum((preds == 1) & (yt == 1)))
    fp = int(np.sum((preds == 1) & (yt == 0)))
    fn = int(np.sum((preds == 0) & (yt == 1)))
    tn = int(np.sum((preds == 0) & (yt == 0)))

    accuracy = (tp + tn) / len(yt)
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    return {
        "accuracy": round(float(accuracy), 4),
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "f1": round(float(f1), 4),
        "pr_auc": round(compute_pr_auc(yt, yp), 4),
    }


def compute_pr_auc(y_true: np.ndarray, y_prob: np.ndarray) -> float:
    """Compute Precision-Recall AUC using trapezoidal integration over sorted thresholds."""
    total_pos = int(np.sum(y_true == 1))
    if total_pos == 0:
        return 0.0

    order = np.argsort(-y_prob)
    yt_sorted = y_true[order]

    tp_cum = np.cumsum(yt_sorted == 1)
    fp_cum = np.cumsum(yt_sorted == 0)

    precisions = tp_cum / (tp_cum + fp_cum)
    recalls = tp_cum / total_pos

    # Prepend (recall=0, precision=1) anchor
    recalls = np.concatenate(([0.0], recalls))
    precisions = np.concatenate(([1.0], precisions))
    return float(np.trapezoid(precisions, recalls))


def evaluate_lead_times(
    region_series: Dict[str, List[WindowAggregate]],
    ground_truth: List[GroundTruthEvent],
    forecaster,
    horizons_hours: Iterable[int] = (48, 24, 12, 6),
    lookback_windows: int = 3,
    window_hours: int = 6,
    threshold: float = 0.5,
) -> Dict[int, Dict[str, float]]:
    """Evaluate unrest emergence prediction metrics across multiple lead-time horizons."""
    results: Dict[int, Dict[str, float]] = {}
    for horizon in horizons_hours:
        X, y_emerge, _, meta = build_training_sequences(
            region_series=region_series,
            ground_truth=ground_truth,
            lookback_windows=lookback_windows,
            horizon_hours=horizon,
            window_hours=window_hours,
        )
        if len(X) == 0:
            results[horizon] = {
                "accuracy": 0.0,
                "precision": 0.0,
                "recall": 0.0,
                "f1": 0.0,
                "pr_auc": 0.0,
                "support_pos": 0,
            }
            continue

        probs = [
            forecaster.predict(X[i], region=meta[i]["region"]).emergence_prob
            for i in range(len(X))
        ]
        metrics = compute_classification_metrics(y_emerge, probs, threshold=threshold)
        metrics["support_pos"] = int(np.sum(y_emerge == 1))
        results[horizon] = metrics

    return results
