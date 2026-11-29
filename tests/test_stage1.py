"""Unit tests for Stage-1 ingestion, preprocessing, and event extraction."""

from datetime import datetime, timezone

from src.extraction import CivilUnrestExtractor, LifecycleStage
from src.ingestion import load_ground_truth, load_social_posts
from src.preprocessing import RegionResolver, assign_time_bucket, clean_social_text


def test_clean_social_text_normalizes_urls_and_mentions():
    raw = "Hey @admin check https://example.com #GeneralStrike issssss huge!"
    cleaned = clean_social_text(raw, demojize=False)
    assert "https://" not in cleaned
    assert "@admin" not in cleaned
    assert "@user" in cleaned
    assert "GeneralStrike" in cleaned
    assert "issssss" not in cleaned


def test_region_resolver_and_time_bucket():
    resolver = RegionResolver.from_config("configs/config.yaml")
    assert resolver.resolve("Marching near Jantar Mantar today") == "Central Delhi"
    assert resolver.resolve("Gathering at Azad Maidan", hint="Mumbai") == "Mumbai"
    assert resolver.resolve("Nothing location-specific here") == "UNKNOWN"

    ts = datetime(2026, 10, 11, 14, 45, tzinfo=timezone.utc)
    bucket = assign_time_bucket(ts, window_hours=6)
    assert bucket == datetime(2026, 10, 11, 12, 0, tzinfo=timezone.utc)


def test_load_sample_data_and_stage1_extraction():
    posts = load_social_posts("data/sample/sample_posts.jsonl")
    events_gt = load_ground_truth("data/sample/sample_acled.csv")
    assert len(posts) == 6
    assert len(events_gt) == 3

    extractor = CivilUnrestExtractor(backend="hybrid")
    results = extractor.extract_batch(posts)
    assert len(results) == 6

    # p001 -> GRIEVANCE
    assert results[0].resolved_region == "Central Delhi"
    assert any(e.lifecycle_stage == LifecycleStage.GRIEVANCE for e in results[0].events)

    # p002 -> MOBILIZATION with actor, time, scale, target
    mob_events = [e for e in results[1].events if e.lifecycle_stage == LifecycleStage.MOBILIZATION]
    assert len(mob_events) == 1
    args = mob_events[0].arguments
    assert args.actor_organizer == "Metro Workers Union"
    assert args.time is not None and "tomorrow" in args.time.lower()
    assert args.scale is not None and "thousands" in args.scale.lower()
    assert args.target is not None and "privatization" in args.target.lower()

    # p004 -> ESCALATION
    assert any(e.lifecycle_stage == LifecycleStage.ESCALATION for e in results[3].events)

    # p006 -> Benign post should yield zero unrest events
    assert results[5].resolved_region == "Bengaluru"
    assert results[5].events == []
