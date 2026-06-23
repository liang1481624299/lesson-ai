"""健康检查与根路由测试"""

import pytest


def test_root_returns_message(client):
    resp = client.get("/")
    assert resp.status_code == 200
    body = resp.json()
    assert "message" in body or "msg" in body


def test_health_returns_healthy(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"


def test_ready_returns_checks(client):
    resp = client.get("/ready")
    assert resp.status_code in (200, 503)
    body = resp.json()
    assert "checks" in body
    assert "required_env" in body["checks"]
