"""认证路由测试：注册、登录、session、密码、管理员"""

import pytest


# ── 辅助：注册 + 登录，返回 session_id ──


def _register_and_login(client, username="testuser", password="pass123456"):
    client.post("/api/auth/register", json={"username": username, "password": password})
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    return resp.json()


# ── 注册 ──


def test_register_success(client):
    resp = client.post(
        "/api/auth/register",
        json={"username": "newuser", "password": "secret123", "nickname": "新用户"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert "user_id" in body


def test_register_duplicate(client):
    client.post("/api/auth/register", json={"username": "dup_user", "password": "pass123"})
    resp = client.post("/api/auth/register", json={"username": "dup_user", "password": "pass123"})
    assert resp.status_code in (400, 500)


# ── 登录 ──


def test_login_success(client):
    login = _register_and_login(client, "login_ok", "mypass123")
    assert login["success"] is True
    assert "session_id" in login


def test_login_wrong_password(client):
    client.post("/api/auth/register", json={"username": "wp_user", "password": "correct"})
    resp = client.post("/api/auth/login", json={"username": "wp_user", "password": "wrong"})
    assert resp.status_code == 401


# ── Session 验证 ──


def test_validate_session(client):
    login = _register_and_login(client, "sess_user", "pass123456")
    sid = login["session_id"]
    resp = client.get(f"/api/auth/validate?session_id={sid}")
    assert resp.status_code == 200
    assert resp.json()["valid"] is True


def test_validate_expired_session(client):
    resp = client.get("/api/auth/validate?session_id=nonexistent-fake-id")
    assert resp.status_code == 200
    assert resp.json()["valid"] is False


# ── 修改密码 ──


def test_update_password(client):
    login = _register_and_login(client, "pwd_user", "oldpass123")
    sid = login["session_id"]
    resp = client.put(
        f"/api/auth/password?session_id={sid}",
        json={"old_password": "oldpass123", "new_password": "newpass456"},
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True


# ── 删除用户 ──


def test_delete_user(client):
    login = _register_and_login(client, "del_user", "delpass123")
    sid = login["session_id"]
    resp = client.delete(f"/api/auth/user?password=delpass123&session_id={sid}")
    assert resp.status_code == 200
    assert resp.json()["success"] is True


# ── 管理员操作 ──


def test_admin_set_status(client):
    login = _register_and_login(client, "admin_target", "pass123456")
    target_uid = login["user_id"]

    # 用另一个用户尝试设 admin（无权限）
    login2 = _register_and_login(client, "admin_actor", "pass123456")
    sid2 = login2["session_id"]
    resp = client.post(
        f"/api/auth/admin/set-status?user_id={target_uid}&session_id={sid2}",
        json={"is_admin": 1, "new_password": "pass123456"},
    )
    # 非管理员应该被拒绝
    assert resp.status_code == 403


def test_non_admin_cannot_list_users(client):
    login = _register_and_login(client, "list_user", "pass123456")
    sid = login["session_id"]
    resp = client.get(f"/api/auth/users?session_id={sid}")
    assert resp.status_code == 403
