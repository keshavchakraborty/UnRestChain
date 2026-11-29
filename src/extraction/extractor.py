"""Stage-1 Civil Unrest Event Extractor (Hybrid Lexicon/Pattern + Transformer)."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from src.extraction.schema import (
    EventArguments,
    ExtractedEvent,
    LifecycleStage,
    PostExtractionResult,
)
from src.ingestion.loader import SocialPost
from src.preprocessing.cleaner import clean_social_text
from src.preprocessing.geoparser import RegionResolver

# Domain-adapted trigger lexicons grouped by unrest lifecycle stage.
_TRIGGER_LEXICON: Dict[LifecycleStage, Tuple[str, ...]] = {
    LifecycleStage.ESCALATION: (
        "clash",
        "clashes",
        "riot",
        "riots",
        "tear gas",
        "teargas",
        "lathi charge",
        "baton charge",
        "stone pelting",
        "arson",
        "vandalism",
        "water cannon",
        "curfew",
        "violence",
        "barricade broken",
    ),
    LifecycleStage.ASSEMBLY: (
        "protest",
        "protesting",
        "protests",
        "strike",
        "bandh",
        "hartal",
        "sit-in",
        "dharna",
        "walkout",
        "blockade",
        "chakka jam",
        "demonstration",
        "picket",
    ),
    LifecycleStage.MOBILIZATION: (
        "march",
        "rally",
        "gather",
        "assemble",
        "call to action",
        "join us",
        "boycott",
        "mobilize",
        "shut down",
        "shutdown",
        "general strike",
        "hit the streets",
    ),
    LifecycleStage.GRIEVANCE: (
        "unfair",
        "outrage",
        "injustice",
        "brutality",
        "corrupt",
        "exploitation",
        "fed up",
        "unacceptable",
        "betrayal",
        "demand justice",
        "hike",
        "layoffs",
    ),
}

_TIME_RE = re.compile(
    r"\b(?:today|tonight|tomorrow|this\s+(?:morning|evening|weekend)|"
    r"\d{1,2}(?::\d{2})?\s*(?:am|pm)|on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b",
    re.IGNORECASE,
)
_SCALE_RE = re.compile(
    r"\b(?:hundreds|thousands|lakhs|millions|massive|citywide|nationwide|huge\s+crowd|"
    r"\d{2,6}\+?\s*(?:people|protesters|workers|students|demonstrators))\b",
    re.IGNORECASE,
)
_ACTOR_RE = re.compile(
    r"\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,3}\s+"
    r"(?:Union|Students|Workers|Association|Front|Federation|Farmers|Coalition|Forum))\b"
)
_TARGET_RE = re.compile(
    r"\b(?:against|targeting|outside)\s+(?:the\s+)?([A-Za-z0-9\s]{3,40}?)(?=[.,;!?\n]|$|\s+(?:at|in|on|near|tomorrow|today))",
    re.IGNORECASE,
)
_LOCATION_RE = re.compile(
    r"\b(?:at|near|outside|in)\s+([A-Z][A-Za-z0-9\s]{2,35}?)(?=[.,;!?\n]|$|\s+(?:at|on|tomorrow|today|against))",
)


class CivilUnrestExtractor:
    """Extracts civil unrest triggers and structured arguments from social media posts.

    Supports two backends:
      - `hybrid`: Fast domain-adapted lexicon + regex/span extraction (zero external weights).
      - `transformer`: Fine-tuned Hugging Face token-classification model (when checkpoint exists).
    """

    def __init__(
        self,
        backend: str = "hybrid",
        model_path: Optional[str | Path] = None,
        region_resolver: Optional[RegionResolver] = None,
    ) -> None:
        self.backend = backend
        self.model_path = Path(model_path) if model_path else None
        self.region_resolver = region_resolver or RegionResolver.from_config()
        self._hf_pipeline = None

        if self.backend == "transformer":
            self._init_transformer()

    def _init_transformer(self) -> None:
        """Lazily load fine-tuned Hugging Face token-classification pipeline."""
        if self.model_path is None or not self.model_path.exists():
            raise FileNotFoundError(
                f"Transformer checkpoint not found at '{self.model_path}'. "
                "Train a model via `src/extraction/train_extractor.py` or use backend='hybrid'."
            )
        from transformers import pipeline  # lazy import

        self._hf_pipeline = pipeline(
            "token-classification",
            model=str(self.model_path),
            aggregation_strategy="simple",
        )

    def extract_text(
        self,
        text: str,
        post_id: str = "ad_hoc",
        timestamp=None,
        region_hint: Optional[str] = None,
    ) -> PostExtractionResult:
        """Run Stage-1 extraction on a raw text string."""
        from datetime import datetime, timezone

        ts = timestamp or datetime.now(timezone.utc)
        cleaned = clean_social_text(text)
        resolved_region = self.region_resolver.resolve(cleaned, hint=region_hint)

        if self.backend == "transformer" and self._hf_pipeline is not None:
            events = self._extract_with_transformer(cleaned, resolved_region)
        else:
            events = self._extract_hybrid(cleaned, resolved_region)

        return PostExtractionResult(
            post_id=post_id,
            timestamp=ts,
            resolved_region=resolved_region,
            cleaned_text=cleaned,
            events=events,
        )

    def extract_post(self, post: SocialPost) -> PostExtractionResult:
        """Run Stage-1 extraction on a normalized `SocialPost`."""
        return self.extract_text(
            text=post.text,
            post_id=post.post_id,
            timestamp=post.timestamp,
            region_hint=post.source_region_hint,
        )

    def extract_batch(self, posts: List[SocialPost]) -> List[PostExtractionResult]:
        """Run Stage-1 extraction over a list of `SocialPost` objects."""
        return [self.extract_post(p) for p in posts]

    def _extract_hybrid(self, cleaned_text: str, resolved_region: str) -> List[ExtractedEvent]:
        """Extract triggers, lifecycle stage, and structured arguments using domain patterns."""
        lowered = cleaned_text.lower()
        found_triggers: List[Tuple[str, LifecycleStage]] = []
        seen_stages = set()

        for stage, keywords in _TRIGGER_LEXICON.items():
            for kw in keywords:
                if re.search(rf"\b{re.escape(kw)}\b", lowered):
                    if stage not in seen_stages:
                        found_triggers.append((kw, stage))
                        seen_stages.add(stage)
                    break

        if not found_triggers:
            return []

        args = self._extract_arguments(cleaned_text, resolved_region)
        events: List[ExtractedEvent] = []
        for trigger_kw, stage in found_triggers:
            # Escalation indicators are stronger when ESCALATION or urgent scale cues appear.
            escalation_ind = args.escalation_indicator
            if stage == LifecycleStage.ESCALATION and not escalation_ind:
                escalation_ind = f"explicit_{trigger_kw.replace(' ', '_')}"

            stage_args = args.model_copy(update={"escalation_indicator": escalation_ind})
            confidence = self._score_confidence(stage, stage_args)
            events.append(
                ExtractedEvent(
                    trigger=trigger_kw,
                    lifecycle_stage=stage,
                    arguments=stage_args,
                    confidence=confidence,
                )
            )
        return events

    def _extract_arguments(self, text: str, resolved_region: str) -> EventArguments:
        """Extract actor, location, time, target, scale, and escalation cues."""
        actor_match = _ACTOR_RE.search(text)
        loc_match = _LOCATION_RE.search(text)
        time_match = _TIME_RE.search(text)
        target_match = _TARGET_RE.search(text)
        scale_match = _SCALE_RE.search(text)

        location = loc_match.group(1).strip() if loc_match else None
        if not location and resolved_region != "UNKNOWN":
            location = resolved_region

        escalation_indicator = None
        if re.search(r"\b(urgent|now|immediately|clash|tear gas|brutality|shut down)\b", text, re.I):
            escalation_indicator = "high_urgency"

        return EventArguments(
            actor_organizer=actor_match.group(1).strip() if actor_match else None,
            location=location,
            time=time_match.group(0).strip() if time_match else None,
            target=target_match.group(1).strip() if target_match else None,
            scale=scale_match.group(0).strip() if scale_match else None,
            escalation_indicator=escalation_indicator,
        )

    @staticmethod
    def _score_confidence(stage: LifecycleStage, args: EventArguments) -> float:
        """Compute heuristic confidence based on argument completeness."""
        populated = sum(
            1
            for v in (
                args.actor_organizer,
                args.location,
                args.time,
                args.target,
                args.scale,
            )
            if v
        )
        base = 0.65 if stage in (LifecycleStage.MOBILIZATION, LifecycleStage.ASSEMBLY) else 0.70
        return round(min(0.98, base + populated * 0.06), 2)

    def _extract_with_transformer(self, cleaned_text: str, resolved_region: str) -> List[ExtractedEvent]:
        """Decode Hugging Face token-classification spans into `ExtractedEvent` objects."""
        entities = self._hf_pipeline(cleaned_text)
        args = self._extract_arguments(cleaned_text, resolved_region)
        events: List[ExtractedEvent] = []
        for ent in entities:
            label = ent.get("entity_group", "").upper()
            if label in LifecycleStage.__members__:
                events.append(
                    ExtractedEvent(
                        trigger=ent["word"].strip(),
                        lifecycle_stage=LifecycleStage(label),
                        arguments=args,
                        confidence=round(float(ent.get("score", 0.8)), 2),
                    )
                )
        return events
