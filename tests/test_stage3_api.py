"""Integration tests for Stage-3 FastAPI backend endpoints.

Calls route handler functions directly (no HTTP transport) to avoid
the httpx.ASGITransport async-only limitation in httpx 0.29 and the
Starlette 1.10 TestClient lifespan deadlock on Windows with anyio 4.x.
"""

import pytest

from app.backend.main import (
    AnalyzeRequest,
    analyze_post,
    get_dashboard,
    health,
    reset_stream,
    state,
)


@pytest.fixture(scope="module", autouse=True)
def reset_state_before_suite():
    state.reset()
    yield
    state.reset()


def test_health_endpoint():
    result = health()
    assert result["status"] == "ok"
    assert isinstance(result["regions"], list)
    assert len(result["regions"]) == 4
    assert result["active_posts"] == 6


def test_dashboard_endpoint():
    payload = get_dashboard(threshold=0.4)
    assert payload["threshold"] == 0.4
    assert len(payload["regional_forecasts"]) == 4
    assert len(payload["extractions"]) >= 6
    assert len(payload["lead_time_metrics"]) == 4
    assert len(payload["ground_truth"]) == 3
    assert "overall" in payload["extraction_metrics"]
    assert payload["extraction_metrics"]["overall"]["f1"] > 0.5
    assert "pr_auc" in payload["prediction_summary"]
    assert len(payload["lifecycle_distribution"]) == 4
    for m in payload["lead_time_metrics"]:
        assert 0.0 <= m["pr_auc"] <= 1.0


def test_analyze_post():
    req = AnalyzeRequest(
        text="Metro Workers Union calls to march tomorrow 9 AM near MG Road in Bengaluru!",
        region_hint="Bengaluru",
        add_to_stream=True,
    )
    data = analyze_post(req)
    assert data["added_to_stream"] is True
    assert data["extraction"]["resolved_region"] == "Bengaluru"
    assert len(data["extraction"]["events"]) >= 1


def test_reset_stream():
    result = reset_stream()
    assert result["status"] == "reset"
    assert result["active_posts"] == 6
