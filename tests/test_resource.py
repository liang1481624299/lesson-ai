"""资源查询路由测试"""

from unittest.mock import MagicMock, patch

import pytest


def test_query_resource_url(client):
    """根据资源名称查询 URL"""
    mock_collection = MagicMock()
    mock_collection.query.return_value = {
        "documents": [["物理实验, https://example.com/physics"]],
        "metadatas": [[{"url": "https://example.com/physics"}]],
    }
    # 直接 patch 实例的 get_or_create_collection
    import main
    original_method = main.chroma_resource_conn.get_or_create_collection
    main.chroma_resource_conn.get_or_create_collection = MagicMock(return_value=mock_collection)
    try:
        resp = client.post(
            "/api/resource/query-url",
            json={"resource_name": "物理实验"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["success"] is True
    finally:
        main.chroma_resource_conn.get_or_create_collection = original_method


def test_query_national_resources(client, mock_zhipuai):
    """国平台资源查询（数据不足时 AI 补充）"""
    mock_car = MagicMock()
    mock_car.count.return_value = 0
    mock_car.get.return_value = {"documents": [], "metadatas": []}

    mock_teach = MagicMock()
    mock_teach.count.return_value = 0
    mock_teach.get.return_value = {"documents": [], "metadatas": []}

    mock_ai_resp = MagicMock()
    mock_ai_resp.choices = [
        MagicMock(message=MagicMock(content='[{"name":"资源1","description":"desc1"}]'))
    ]
    mock_zhipuai.return_value.chat.completions.create.return_value = mock_ai_resp

    import main
    call_count = 0
    original_method = main.chroma_resource_conn.get_or_create_collection

    def side_effect(name):
        nonlocal call_count
        call_count += 1
        if call_count <= 1:
            return mock_car
        return mock_teach

    main.chroma_resource_conn.get_or_create_collection = side_effect
    try:
        resp = client.post(
            "/api/resource/query-national-resources",
            json={"topic": "碳中和", "n_results": 3},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["success"] is True
        assert "resources" in body
    finally:
        main.chroma_resource_conn.get_or_create_collection = original_method
