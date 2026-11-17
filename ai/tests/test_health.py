from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_no_key_required():
    """Health endpoint is public — no AI key needed."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "meetpilot-ai"}


def test_non_health_route_requires_key(monkeypatch):
    """Any non-health route is blocked without the correct X-AI-Key header."""
    monkeypatch.setenv("AI_SERVICE_KEY", "test-secret-key-32bytes-minimum!!")
    response = client.get("/nonexistent-route")
    assert response.status_code == 401


def test_non_health_route_with_valid_key(monkeypatch):
    """With valid X-AI-Key, request passes middleware to router (404 for unknown route)."""
    monkeypatch.setenv("AI_SERVICE_KEY", "test-secret-key-32bytes-minimum!!")
    response = client.get(
        "/nonexistent-route",
        headers={"x-ai-key": "test-secret-key-32bytes-minimum!!"},
    )
    assert response.status_code == 404
