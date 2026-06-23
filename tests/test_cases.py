"""教学案例 CRUD + 评论/点赞 测试"""

import pytest


def _register_and_login(client, username="case_user", password="pass123456"):
    client.post("/api/auth/register", json={"username": username, "password": password})
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    return resp.json()


def _create_case(client, session_id, case_id="case-001"):
    return client.post(
        f"/api/cases?session_id={session_id}",
        json={
            "id": case_id,
            "themeId": "theme-1",
            "title": "物理力学教学案例",
            "grade": "初中",
            "subjects": ["物理", "数学"],
            "content": {"intro": "跨学科力学教学"},
            "author": "张老师",
        },
    )


def test_get_cases(client, fake_cases):
    resp = client.get("/api/cases")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert isinstance(body["cases"], list)


def test_get_case_by_id(client, fake_cases):
    login = _register_and_login(client, "case_detail_user")
    _create_case(client, login["session_id"], "detail-001")

    resp = client.get("/api/cases/detail-001")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["case"]["title"] == "物理力学教学案例"
    # 浏览量应该 +1
    assert body["case"]["views"] >= 1


def test_create_case(client, fake_cases):
    login = _register_and_login(client, "case_create_user")
    resp = _create_case(client, login["session_id"], "new-001")
    assert resp.status_code == 200
    assert resp.json()["success"] is True


def test_update_case(client, fake_cases):
    login = _register_and_login(client, "case_upd_user")
    sid = login["session_id"]
    _create_case(client, sid, "upd-001")

    resp = client.put(
        "/api/cases/upd-001?session_id=" + sid,
        json={"title": "更新后的标题"},
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True


def test_delete_case(client, fake_cases):
    login = _register_and_login(client, "case_del_user")
    sid = login["session_id"]
    _create_case(client, sid, "del-001")

    resp = client.delete("/api/cases/del-001?session_id=" + sid)
    assert resp.status_code == 200
    assert resp.json()["success"] is True


def test_add_comment(client, fake_cases):
    login = _register_and_login(client, "case_comment_user")
    _create_case(client, login["session_id"], "comment-001")

    resp = client.post(
        "/api/cases/comment-001/comments",
        json={"author": "学生A", "content": "这个案例很好！"},
    )
    assert resp.status_code == 200
    assert resp.json()["success"] is True


def test_toggle_like(client, fake_cases):
    login = _register_and_login(client, "case_like_user")
    _create_case(client, login["session_id"], "like-001")

    resp = client.post("/api/cases/like-001/like")
    assert resp.status_code == 200
    assert resp.json()["success"] is True
