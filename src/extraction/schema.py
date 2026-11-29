"""Pydantic schemas for Stage-1 extracted civil unrest events."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field


class LifecycleStage(str, Enum):
    """Observable progression stages of civil unrest."""

    GRIEVANCE = "GRIEVANCE"
    MOBILIZATION = "MOBILIZATION"
    ASSEMBLY = "ASSEMBLY"
    ESCALATION = "ESCALATION"


class EventArguments(BaseModel):
    """Structured arguments linked to a civil unrest trigger."""

    actor_organizer: Optional[str] = None
    location: Optional[str] = None
    time: Optional[str] = None
    target: Optional[str] = None
    scale: Optional[str] = None
    escalation_indicator: Optional[str] = None


class ExtractedEvent(BaseModel):
    """A single extracted trigger and its associated arguments."""

    trigger: str
    lifecycle_stage: LifecycleStage
    arguments: EventArguments = Field(default_factory=EventArguments)
    confidence: float = Field(ge=0.0, le=1.0)


class PostExtractionResult(BaseModel):
    """Complete Stage-1 output for a single social media post."""

    post_id: str
    timestamp: datetime
    resolved_region: str
    cleaned_text: str
    events: List[ExtractedEvent] = Field(default_factory=list)
