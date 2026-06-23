"""知识图谱查询路由测试"""

from unittest.mock import patch

import pytest


def test_kg_query_returns_nodes_links(client, mock_kg_query):
    """正常查询返回 nodes 和 links"""
    mock_kg_query.return_value = [
        {
            "nodes": [
                {"id": "n1", "label": "物理", "type": "学科"},
                {"id": "n2", "label": "力学", "type": "知识点"},
            ],
            "links": [
                {"source": "n1", "target": "n2", "type": "包含"},
            ],
        }
    ]

    resp = client.post("/api/kg/query", json={"queries": ["物理"], "n_results": 5})
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert len(body["nodes"]) == 2
    assert len(body["links"]) == 1


def test_kg_query_empty(client, mock_kg_query):
    """空查询返回空结果"""
    mock_kg_query.return_value = []

    resp = client.post("/api/kg/query", json={"queries": ["不存在的内容"], "n_results": 5})
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["nodes"] == []
    assert body["links"] == []


def test_kg_query_single(client, mock_kg_query):
    """单条查询快捷方式"""
    mock_kg_query.return_value = [
        {
            "nodes": [{"id": "n1", "label": "数学", "type": "学科"}],
            "links": [],
        }
    ]

    resp = client.post("/api/kg/query/single?query=数学&n_results=3")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True


def test_kg_query_error(client, mock_kg_query):
    """Neo4j 不可用时返回 500"""
    mock_kg_query.side_effect = ValueError("Neo4j 连接失败")

    resp = client.post("/api/kg/query", json={"queries": ["test"], "n_results": 5})
    assert resp.status_code == 500
