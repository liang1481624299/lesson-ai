"""Chroma 向量数据库路由测试"""

from unittest.mock import MagicMock, patch

import pytest


def test_add_documents(client):
    """添加文档到 Chroma 集合"""
    mock_collection = MagicMock()
    with patch("main.chroma_kg_conn") as mock_conn:
        mock_conn.get_or_create_collection.return_value = mock_collection
        resp = client.post(
            "/api/chroma/add-documents",
            json={
                "collection_name": "test_col",
                "documents": ["doc1", "doc2"],
                "metadatas": [{"k": "v1"}, {"k": "v2"}],
                "ids": ["id1", "id2"],
            },
        )
        assert resp.status_code == 200
        assert resp.json()["success"] is True


def test_query_documents(client):
    """查询 Chroma 集合"""
    mock_collection = MagicMock()
    mock_collection.query.return_value = {
        "documents": [["result1"]],
        "metadatas": [[{"k": "v"}]],
        "distances": [[0.5]],
    }
    with patch("main.chroma_kg_conn") as mock_conn:
        mock_conn.get_or_create_collection.return_value = mock_collection
        resp = client.post(
            "/api/chroma/query",
            json={
                "collection_name": "test_col",
                "query_texts": ["查询词"],
                "n_results": 3,
            },
        )
        assert resp.status_code == 200
        assert resp.json()["success"] is True


def test_list_collections(client):
    """列出 Chroma 所有集合"""
    mock_col1 = MagicMock()
    mock_col1.name = "col_a"
    mock_col2 = MagicMock()
    mock_col2.name = "col_b"
    with patch("main.chroma_kg_conn") as mock_conn:
        mock_conn.client.list_collections.return_value = [mock_col1, mock_col2]
        resp = client.get("/api/chroma/collections")
        assert resp.status_code == 200
        body = resp.json()
        assert body["success"] is True
        assert "col_a" in body["collections"]


def test_delete_collection(client):
    """删除 Chroma 集合"""
    with patch("main.chroma_kg_conn") as mock_conn:
        resp = client.delete("/api/chroma/collection/old_col")
        assert resp.status_code == 200
        assert resp.json()["success"] is True
        mock_conn.client.delete_collection.assert_called_once_with(name="old_col")
