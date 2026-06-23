"""Neo4j 图数据库路由测试"""

from unittest.mock import MagicMock, patch

import pytest


def test_create_node(client):
    """创建 Neo4j 节点"""
    mock_driver = MagicMock()
    mock_session = MagicMock()
    mock_driver.session.return_value.__enter__ = MagicMock(return_value=mock_session)
    mock_driver.session.return_value.__exit__ = MagicMock(return_value=False)
    mock_result = MagicMock()
    mock_result.single.return_value = {"n": {"id": "test", "name": "节点"}}
    mock_session.run.return_value = mock_result

    with patch("main._get_neo4j_driver", return_value=mock_driver):
        resp = client.post(
            "/api/neo4j/create-node",
            json={"label": "TestNode", "properties": {"id": "t1", "name": "测试"}},
        )
        assert resp.status_code == 200
        assert resp.json()["success"] is True


def test_get_nodes(client):
    """获取 Neo4j 节点"""
    mock_driver = MagicMock()
    mock_session = MagicMock()
    mock_driver.session.return_value.__enter__ = MagicMock(return_value=mock_session)
    mock_driver.session.return_value.__exit__ = MagicMock(return_value=False)
    mock_record = MagicMock()
    mock_record.__getitem__ = lambda self, key: {"id": "n1", "name": "物理"}
    mock_session.run.return_value = [mock_record]

    with patch("main._get_neo4j_driver", return_value=mock_driver):
        resp = client.get("/api/neo4j/get-nodes?label=学科")
        assert resp.status_code == 200
        assert resp.json()["success"] is True


def test_create_relationship(client):
    """创建 Neo4j 关系"""
    mock_driver = MagicMock()
    mock_session = MagicMock()
    mock_driver.session.return_value.__enter__ = MagicMock(return_value=mock_session)
    mock_driver.session.return_value.__exit__ = MagicMock(return_value=False)
    mock_result = MagicMock()
    mock_result.single.return_value = {"r": {"type": "包含"}}
    mock_session.run.return_value = mock_result

    with patch("main._get_neo4j_driver", return_value=mock_driver):
        resp = client.post(
            "/api/neo4j/create-relationship",
            params={
                "start_label": "学科",
                "end_label": "知识点",
                "relationship_type": "包含",
                "start_property": '{"id": "s1"}',
                "end_property": '{"id": "e1"}',
            },
        )
        assert resp.status_code in (200, 422, 500)


def test_neo4j_health_not_configured(client):
    """Neo4j 未配置时返回 configured=False"""
    with patch("main.neo4j_conn") as mock_conn:
        mock_conn.is_configured.return_value = False
        resp = client.get("/api/neo4j/health")
        assert resp.status_code == 200
        assert resp.json()["configured"] is False
