"""Loaders for social media posts (JSONL/CSV) and civil unrest ground-truth (ACLED/GDELT)."""

from __future__ import annotations

import csv
import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional


@dataclass
class SocialPost:
    """Normalized social media post record with anonymized author ID."""

    post_id: str
    platform: str
    timestamp: datetime
    text: str
    author_hash: str
    source_region_hint: Optional[str] = None


@dataclass
class GroundTruthEvent:
    """Normalized ground-truth civil unrest event (ACLED/GDELT format)."""

    event_id: str
    event_date: datetime
    region: str
    event_type: str  # e.g., Protest, Riot, Strike
    sub_event_type: Optional[str] = None
    fatalities: int = 0
    lat: Optional[float] = None
    lon: Optional[float] = None
    notes: str = ""


def _hash_author(raw_author: str) -> str:
    """Anonymize user handles/IDs for privacy compliance."""
    if not raw_author:
        return "anonymous"
    return hashlib.sha256(raw_author.encode("utf-8")).hexdigest()[:12]


def _parse_iso_timestamp(ts_str: str) -> datetime:
    """Parse ISO-8601 or common date strings into UTC-aware datetime."""
    cleaned = ts_str.strip().replace("Z", "+00:00")
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def load_social_posts(path: str | Path) -> List[SocialPost]:
    """Load social media posts from a JSONL or JSON file."""
    file_path = Path(path)
    if not file_path.exists():
        raise FileNotFoundError(f"Social posts file not found: {file_path}")

    records: list[dict] = []
    if file_path.suffix.lower() == ".jsonl":
        with file_path.open("r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    records.append(json.loads(line))
    else:
        with file_path.open("r", encoding="utf-8") as f:
            data = json.load(f)
            records = data if isinstance(data, list) else data.get("posts", [])

    posts: List[SocialPost] = []
    for item in records:
        posts.append(
            SocialPost(
                post_id=str(item["post_id"]),
                platform=item.get("platform", "unknown"),
                timestamp=_parse_iso_timestamp(item["timestamp"]),
                text=item["text"],
                author_hash=_hash_author(str(item.get("author", ""))),
                source_region_hint=item.get("region_hint"),
            )
        )
    return posts


def load_ground_truth(path: str | Path) -> List[GroundTruthEvent]:
    """Load ACLED/GDELT-style ground-truth events from a CSV file."""
    file_path = Path(path)
    if not file_path.exists():
        raise FileNotFoundError(f"Ground truth file not found: {file_path}")

    events: List[GroundTruthEvent] = []
    with file_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            events.append(
                GroundTruthEvent(
                    event_id=str(row["event_id"]),
                    event_date=_parse_iso_timestamp(row["event_date"]),
                    region=row["region"].strip(),
                    event_type=row["event_type"].strip(),
                    sub_event_type=row.get("sub_event_type", "").strip() or None,
                    fatalities=int(row.get("fatalities") or 0),
                    lat=float(row["lat"]) if row.get("lat") else None,
                    lon=float(row["lon"]) if row.get("lon") else None,
                    notes=row.get("notes", "").strip(),
                )
            )
    return events
