"""Stage-1 extraction and Stage-2 forecasting + lead-time analysis metrics."""

from __future__ import annotations

from typing import Dict, Iterable, List

import numpy as np

from src.extraction.schema import LifecycleStage, PostExtractionResult
from src.forecasting.aggregator import WindowAggregate, build_training_sequences
from src.ingestion.loader import GroundTruthEvent

ARGUMENT_ROLES = ("actor_organizer", "location", "time", "target", "scale")


def _prf(tp: int, fp: int, fn: int) -> Dict[str, float]:
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "tp": tp,
        "fp": fp,
        "fn": fn,
    }


def evaluate_stage1_extraction(
    predictions: List[PostExtractionResult],
    gold_records: List[dict],
) -> Dict[str, object]:
    """Compute Stage-1 trigger/lifecycle and argument Precision, Recall, and F1."""
    pred_by_id = {p.post_id: p for p in predictions}

    overall_tp = overall_fp = overall_fn = 0
    stage_counts = {s.value: {"tp": 0, "fp": 0, "fn": 0} for s in LifecycleStage}
    arg_counts = {r: {"tp": 0, "fp": 0, "fn": 0} for r in ARGUMENT_ROLES}

    for gold in gold_records:
        pid = str(gold["post_id"])
        pred = pred_by_id.get(pid)
        gold_events = gold.get("events", [])
        pred_events = pred.events if pred else []

        gold_stages = {e["lifecycle_stage"] for e in gold_events}
        pred_stages = {e.lifecycle_stage.value for e in pred_events}

        for stage in LifecycleStage:
            s = stage.value
            in_g = s in gold_stages
            in_p = s in pred_stages
            if in_g and in_p:
                overall_tp += 1
                stage_counts[s]["tp"] += 1
            elif in_p and not in_g:
                overall_fp += 1
                stage_counts[s]["fp"] += 1
            elif in_g and not in_p:
                overall_fn += 1
                stage_counts[s]["fn"] += 1

        # Argument-level evaluation (relaxed substring match on populated roles)
        gold_args_map = {e["lifecycle_stage"]: e.get("arguments", {}) for e in gold_events}
        pred_args_map = {e.lifecycle_stage.value: e.arguments.model_dump() for e in pred_events}

        for stage_key in gold_stages | pred_stages:
            g_args = gold_args_map.get(stage_key, {})
            p_args = pred_args_map.get(stage_key, {})
            for role in ARGUMENT_ROLES:
                gv = (g_args.get(role) or "").strip().lower()
                pv = (p_args.get(role) or "").strip().lower()
                if gv and pv:
                    if gv in pv or pv in gv:
                        arg_counts[role]["tp"] += 1
                    else:
                        arg_counts[role]["fp"] += 1
                        arg_counts[role]["fn"] += 1
                elif pv and not gv:
                    arg_counts[role]["fp"] += 1
                elif gv and not pv:
                    arg_counts[role]["fn"] += 1

    return {
        "overall": _prf(overall_tp, overall_fp, overall_fn),
        "by_stage": {
            stage: _prf(c["tp"], c["fp"], c["fn"]) for stage, c in stage_counts.items()
        },
        "by_argument": {
            role: _prf(c["tp"], c["fp"], c["fn"]) for role, c in arg_counts.items()
        },
    }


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
