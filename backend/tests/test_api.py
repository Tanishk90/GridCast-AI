"""Integration tests for FastAPI endpoints."""

import io
from fastapi.testclient import TestClient

from app.data.demo_data import generate_demo_dataset
from app.main import app


def test_health_and_core_endpoints_with_demo_data():
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        health_data = health.json()
        assert health_data["status"] == "ok"
        assert health_data["model_ready"] is True
        assert health_data["data_source"] == "demo"

        forecast = client.get("/api/forecast")
        assert forecast.status_code == 200
        forecast_data = forecast.json()
        assert forecast_data["is_demo"] is True
        assert len(forecast_data["forecast"]) == 24
        assert forecast_data["weather_fallback_active"] is True

        history = client.get("/api/history?limit=72")
        assert history.status_code == 200
        assert len(history.json()["records"]) == 72

        anomalies = client.get("/api/anomalies")
        assert anomalies.status_code == 200
        assert anomalies.json()["total_anomalies"] >= 1

        metrics = client.get("/api/metrics")
        assert metrics.status_code == 200
        metrics_data = metrics.json()
        assert len(metrics_data["splits"]) == 3
        assert metrics_data["best_model"] in {"xgboost", "baseline"}


def test_csv_upload_validation_error_and_success_flow():
    with TestClient(app) as client:
        # 1. Invalid CSV upload returns helpful 400 error details
        bad_resp = client.post(
            "/api/upload",
            files={"file": ("bad.csv", b"timestamp,demand_mw\n2026-10-01 00:00:00,-50\n", "text/csv")},
        )
        assert bad_resp.status_code == 400
        detail = bad_resp.json()["detail"]
        assert "errors" in detail and len(detail["errors"]) >= 1

        # 2. Valid CSV upload updates state to 'uploaded'
        df = generate_demo_dataset(days=14, seed=99).drop(columns=["temperature_c"])
        buf = io.StringIO()
        df.to_csv(buf, index=False)
        ok_resp = client.post(
            "/api/upload",
            files={"file": ("custom_grid.csv", buf.getvalue().encode("utf-8"), "text/csv")},
        )
        assert ok_resp.status_code == 200
        ok_data = ok_resp.json()
        assert ok_data["data_source"] == "uploaded"
        assert ok_data["has_temperature"] is False
        assert ok_data["rows_loaded"] == 14 * 24

        # 3. Reset back to demo data
        reset_resp = client.post("/api/demo/reset")
        assert reset_resp.status_code == 200
        assert reset_resp.json()["data_source"] == "demo"


def test_cors_allows_production_and_localhost_without_wildcards():
    from app.config import Settings

    parsed = Settings(
        allowed_origins=" https://grid-cast-ai.vercel.app/ , *, http://localhost:3000, https://grid-cast-ai.vercel.app "
    ).cors_origins
    assert parsed == ["https://grid-cast-ai.vercel.app", "http://localhost:3000"]
    assert "*" not in parsed

    with TestClient(app) as client:
        for origin in ("https://grid-cast-ai.vercel.app", "http://localhost:3000"):
            preflight = client.options(
                "/api/forecast",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert preflight.status_code == 200
            assert preflight.headers.get("access-control-allow-origin") == origin
            assert preflight.headers.get("access-control-allow-credentials") == "true"

            resp = client.get("/health", headers={"Origin": origin})
            assert resp.status_code == 200
            assert resp.headers.get("access-control-allow-origin") == origin

        disallowed = client.get("/health", headers={"Origin": "https://evil.example.com"})
        assert disallowed.status_code == 200
        assert "access-control-allow-origin" not in disallowed.headers
