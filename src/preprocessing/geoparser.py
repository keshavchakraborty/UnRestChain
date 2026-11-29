"""Region resolution (gazetteer matching) and time-window bucketing."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

import yaml


class RegionResolver:
    """Maps noisy location mentions in text to canonical region names."""

    def __init__(self, region_aliases: Optional[Dict[str, List[str]]] = None) -> None:
        self.region_aliases: Dict[str, List[str]] = region_aliases or {}
        self._compiled_patterns: Dict[str, re.Pattern[str]] = {}
        for region, aliases in self.region_aliases.items():
            terms = [region] + list(aliases)
            escaped = sorted((re.escape(t.lower()) for t in terms if t), key=len, reverse=True)
            if escaped:
                self._compiled_patterns[region] = re.compile(
                    r"\b(?:" + "|".join(escaped) + r")\b", re.IGNORECASE
                )

    @classmethod
    def from_config(cls, config_path: str | Path = "configs/config.yaml") -> "RegionResolver":
        """Load canonical regions and aliases from YAML configuration."""
        with Path(config_path).open("r", encoding="utf-8") as f:
            cfg = yaml.safe_load(f)
        regions_cfg = cfg.get("regions", {})
        aliases = {name: meta.get("aliases", []) for name, meta in regions_cfg.items()}
        return cls(aliases)

    def resolve(self, text: str, hint: Optional[str] = None) -> str:
        """Resolve text (and optional metadata hint) to a canonical region or 'UNKNOWN'."""
        if hint:
            for region, pattern in self._compiled_patterns.items():
                if region.lower() == hint.lower() or pattern.search(hint):
                    return region

        for region, pattern in self._compiled_patterns.items():
            if pattern.search(text):
                return region

        return "UNKNOWN"


def assign_time_bucket(ts: datetime, window_hours: int = 6) -> datetime:
    """Floor a UTC timestamp to the start of its fixed-size time window."""
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    else:
        ts = ts.astimezone(timezone.utc)

    floored_hour = (ts.hour // window_hours) * window_hours
    return ts.replace(hour=floored_hour, minute=0, second=0, microsecond=0)
