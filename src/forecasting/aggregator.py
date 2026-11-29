"""Event-chain aggregation by (region, time_window) and ACLED/GDELT label alignment."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Dict, List, Tuple

import numpy as np

from src.extraction.schema import LifecycleStage, PostExtractionResult
from src.ingestion.loader import GroundTruthEvent
from src.preprocessing.geoparser import assign_time_bucket

FEATURE_NAMES: List[str] = [
    "grievance_count",
    "mobilization_count",
    "assembly_count",
    "escalation_count",
    "total_events",
    "unique_actors_count",
    "scale_mentions_count",
    "escalation_indicator_count",
    "avg_confidence",
    "delta_total_events",
    "delta_mobilization",
    "delta_escalation",
]


@dataclass
class WindowAggregate:
    """Aggregated Stage-1 event signals for a single (region, time_window)."""

    region: str
    window_start: datetime
    features: np.ndarray  # shape: (len(FEATURE_NAMES),)
    top_triggers: List[str]


def aggregate_event_chains(
    extractions: List[PostExtractionResult],
    window_hours: int = 6,
    fill_empty_windows: bool = True,
) -> Dict[str, List[WindowAggregate]]:
    """Group Stage-1 extractions into ordered per-region time-window feature series.

    Args:
        extractions: Outputs from Stage-1 `CivilUnrestExtractor`.
        window_hours: Fixed bucket size in hours (default 6h).
        fill_empty_windows: Fill quiet gaps between first and last observed window with zeros.

    Returns:
        Mapping `{region: [WindowAggregate, ...]}` sorted chronologically.
    """
    grouped: Dict[str, Dict[datetime, List[PostExtractionResult]]] = defaultdict(
        lambda: defaultdict(list)
    )
    for item in extractions:
        if item.resolved_region == "UNKNOWN":
            continue
        bucket = assign_time_bucket(item.timestamp, window_hours=window_hours)
        grouped[item.resolved_region][bucket].append(item)

    region_series: Dict[str, List[WindowAggregate]] = {}
    step = timedelta(hours=window_hours)

    for region, buckets in grouped.items():
        sorted_times = sorted(buckets.keys())
        if fill_empty_windows and len(sorted_times) > 1:
            timeline: List[datetime] = []
            cur = sorted_times[0]
            while cur <= sorted_times[-1]:
                timeline.append(cur)
                cur += step
        else:
            timeline = sorted_times

        aggregates: List[WindowAggregate] = []
        prev_total = 0.0
        prev_mob = 0.0
        prev_esc = 0.0

        for win_time in timeline:
            posts = buckets.get(win_time, [])
            counts = {stage: 0.0 for stage in LifecycleStage}
            actors = set()
            scale_mentions = 0.0
            esc_indicators = 0.0
            confidences: List[float] = []
            triggers: List[str] = []

            for post in posts:
                for ev in post.events:
                    counts[ev.lifecycle_stage] += 1.0
                    confidences.append(ev.confidence)
                    triggers.append(f"{ev.lifecycle_stage.value}:{ev.trigger}")
                    if ev.arguments.actor_organizer:
                        actors.add(ev.arguments.actor_organizer.lower())
                    if ev.arguments.scale:
                        scale_mentions += 1.0
                    if ev.arguments.escalation_indicator:
                        esc_indicators += 1.0

            total = sum(counts.values())
            avg_conf = float(np.mean(confidences)) if confidences else 0.0

            vec = np.array(
                [
                    counts[LifecycleStage.GRIEVANCE],
                    counts[LifecycleStage.MOBILIZATION],
                    counts[LifecycleStage.ASSEMBLY],
                    counts[LifecycleStage.ESCALATION],
                    total,
                    float(len(actors)),
                    scale_mentions,
                    esc_indicators,
                    avg_conf,
                    total - prev_total,
                    counts[LifecycleStage.MOBILIZATION] - prev_mob,
                    counts[LifecycleStage.ESCALATION] - prev_esc,
                ],
                dtype=np.float32,
            )

            prev_total = total
            prev_mob = counts[LifecycleStage.MOBILIZATION]
            prev_esc = counts[LifecycleStage.ESCALATION]

            aggregates.append(
                WindowAggregate(
                    region=region,
                    window_start=win_time,
                    features=vec,
                    top_triggers=triggers[:5],
                )
            )
        region_series[region] = aggregates

    return region_series


def build_training_sequences(
    region_series: Dict[str, List[WindowAggregate]],
    ground_truth: List[GroundTruthEvent],
    lookback_windows: int = 4,
    horizon_hours: int = 24,
    window_hours: int = 6,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, List[dict]]:
    """Create supervised `(X, y_emergence, y_escalation, metadata)` sequences.

    A window ending at `t_end` is labeled positive (`y_emergence = 1`) if any ground-truth
    event in the same region occurs within `(t_end, t_end + horizon_hours]`.
    `y_escalation = 1` if any such event is a Riot / Violent demonstration or has fatalities > 0.
    """
    gt_by_region: Dict[str, List[GroundTruthEvent]] = defaultdict(list)
    for ev in ground_truth:
        gt_by_region[ev.region].append(ev)

    X_list: List[np.ndarray] = []
    y_emerge: List[int] = []
    y_escalate: List[int] = []
    meta: List[dict] = []

    horizon_delta = timedelta(hours=horizon_hours)
    win_delta = timedelta(hours=window_hours)

    for region, series in region_series.items():
        if len(series) < lookback_windows:
            continue

        reg_gt = gt_by_region.get(region, [])
        for idx in range(lookback_windows - 1, len(series)):
            window_slice = series[idx - lookback_windows + 1 : idx + 1]
            seq_matrix = np.stack([w.features for w in window_slice], axis=0)
            t_end = window_slice[-1].window_start + win_delta

            emerge_label = 0
            esc_label = 0
            for gt in reg_gt:
                if t_end < gt.event_date <= t_end + horizon_delta:
                    emerge_label = 1
                    is_violent = (
                        "riot" in gt.event_type.lower()
                        or (gt.sub_event_type and "violent" in gt.sub_event_type.lower())
                        or gt.fatalities > 0
                    )
                    if is_violent:
                        esc_label = 1

            X_list.append(seq_matrix)
            y_emerge.append(emerge_label)
            y_escalate.append(esc_label)
            meta.append(
                {
                    "region": region,
                    "forecast_origin": t_end.isoformat(),
                    "horizon_hours": horizon_hours,
                }
            )

    if not X_list:
        empty_x = np.zeros((0, lookback_windows, len(FEATURE_NAMES)), dtype=np.float32)
        return empty_x, np.zeros((0,), dtype=np.int64), np.zeros((0,), dtype=np.int64), []

    return (
        np.stack(X_list, axis=0),
        np.array(y_emerge, dtype=np.int64),
        np.array(y_escalate, dtype=np.int64),
        meta,
    )
