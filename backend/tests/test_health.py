"""Smoke tests for health check and configuration setup."""


def test_health_endpoint_returns_ok(client):
    """Verify the API health probe responds with HTTP 200 and service status."""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "stagecraft-api"}
