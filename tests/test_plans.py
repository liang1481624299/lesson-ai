"""备课方案 CRUD 测试"""

import pytest


def _register_and_login(client, username="plan_user", password="pass123456"):
    client.post("/api/auth/register", json={"username": username, "password": password})
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    return resp.json()


def _create_plan(client, session_id, user_id, title="测试方案", topic="物理"):
    return client.post(
        f"/api/plans?session_id={session_id}",
        json={
            "title": title,
            "topic": topic,
            "content": {"step": 1, "data": {}},
            "user_id": user_id,
        },
    )


def test_create_plan(client, fake_plans):
    login = _register_and_login(client)
    sid = login["session_id"]
    uid = login["user_id"]

    resp = _create_plan(client, sid, uid)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert "plan_id" in body


def test_create_plan_no_auth(client, fake_plans):
    resp = client.post(
        "/api/plans",
        json={
            "title": "test",
            "topic": "test",
            "content": {},
            "user_id": "any",
        },
    )
    # 没有 session_id → 401（query param 缺失时 FastAPI 可能返回 422）
    assert resp.status_code in (401, 422)


def test_get_plans(client, fake_plans):
    login = _register_and_login(client, "plan_list_user")
    sid = login["session_id"]
    uid = login["user_id"]

    _create_plan(client, sid, uid, "方案A")
    _create_plan(client, sid, uid, "方案B")

    resp = client.get(f"/api/plans?user_id={uid}&session_id={sid}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["count"] == 2


def test_get_plan_by_id(client, fake_plans):
    login = _register_and_login(client, "plan_get_user")
    sid = login["session_id"]
    uid = login["user_id"]

    create_resp = _create_plan(client, sid, uid, "单方案")
    plan_id = create_resp.json()["plan_id"]

    resp = client.get(f"/api/plans/{plan_id}?session_id={sid}")
    assert resp.status_code == 200
    assert resp.json()["plan"]["title"] == "单方案"


def test_update_plan(client, fake_plans):
    login = _register_and_login(client, "plan_upd_user")
    sid = login["session_id"]
    uid = login["user_id"]

    create_resp = _create_plan(client, sid, uid)
    plan_id = create_resp.json()["plan_id"]

    resp = client.put(
        f"/api/plans/{plan_id}?session_id={sid}",
        json={"title": "更新后的方案"},
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True


def test_delete_plan(client, fake_plans):
    login = _register_and_login(client, "plan_del_user")
    sid = login["session_id"]
    uid = login["user_id"]

    create_resp = _create_plan(client, sid, uid)
    plan_id = create_resp.json()["plan_id"]

    resp = client.delete(f"/api/plans/{plan_id}?session_id={sid}")
    assert resp.status_code == 200
    assert resp.json()["success"] is True
