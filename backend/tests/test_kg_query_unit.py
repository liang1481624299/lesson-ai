"""kg_query.py 单元测试：embedding、节点排序、关系裁剪"""

from unittest.mock import MagicMock, patch


def test_get_embedding_siliconflow():
    """SiliconFlow 成功时使用它"""
    with (
        patch("lib.kg_query.SILICONFLOW_API_KEY", "valid-key"),
        patch("lib.kg_query.post") as mock_post,
    ):
        mock_resp = MagicMock()
        mock_resp.json.return_value = {"data": [{"embedding": [0.1, 0.2, 0.3]}]}
        mock_resp.raise_for_status = MagicMock()
        mock_post.return_value = mock_resp

        from lib.kg_query import get_embedding

        result = get_embedding("测试文本")
        assert result == [0.1, 0.2, 0.3]
        # 验证调用了 SiliconFlow
        mock_post.assert_called_once()
        call_args = mock_post.call_args
        assert "siliconflow" in call_args[0][0]


def test_get_embedding_fallback_zhipu():
    """SiliconFlow 失败时回退到智谱"""
    with (
        patch("lib.kg_query.SILICONFLOW_API_KEY", "valid-key"),
        patch("lib.kg_query.ZHIPUAI_API_KEY", "zhipu-key"),
        patch("lib.kg_query.post") as mock_post,
    ):
        # 第一次调用（SiliconFlow）抛异常
        # 第二次调用（智谱）成功
        mock_resp = MagicMock()
        mock_resp.json.return_value = {"data": [{"embedding": [0.4, 0.5]}]}
        mock_resp.raise_for_status = MagicMock()
        mock_post.side_effect = [Exception("SF down"), mock_resp]

        from lib.kg_query import get_embedding

        result = get_embedding("回退测试")
        assert result == [0.4, 0.5]
        assert mock_post.call_count == 2


def test_get_embedding_all_fail():
    """所有 embedding 服务都失败时抛异常"""
    with (
        patch("lib.kg_query.SILICONFLOW_API_KEY", ""),
        patch("lib.kg_query.ZHIPUAI_API_KEY", ""),
    ):
        from lib.kg_query import get_embedding

        try:
            get_embedding("失败测试")
            raise AssertionError("Expected ValueError to be raised")
        except ValueError as e:
            assert "均未配置" in str(e)


def test_select_center_node_ids():
    """节点排序：按相似度 + 类型优先级"""
    from lib.kg_query import _select_center_node_ids

    matches = [
        {"meta": {"kind": "node", "source_id": "n1", "type": "知识点"}, "distance": 0.5},
        {"meta": {"kind": "node", "source_id": "n2", "type": "主题"}, "distance": 0.3},
        {"meta": {"kind": "node", "source_id": "n3", "type": "学科"}, "distance": 0.8},
    ]
    result = _select_center_node_ids(matches, limit=2)
    # 主题(n2) 应该排在最前（类型优先级高 + 距离近）
    assert result[0] == "n2"
    assert len(result) == 2


def test_rank_and_trim_relationships():
    """关系裁剪：按端点 + 类型 + 距离排序"""
    from lib.kg_query import _rank_and_trim_relationships

    relationships = [
        {"source": "center1", "target": "other", "type": "包含", "distance": 0.3},
        {"source": "far", "target": "away", "type": "关联", "distance": 0.9},
        {"source": "center1", "target": "near", "type": "涵盖", "distance": 0.1},
    ]
    result = _rank_and_trim_relationships(relationships, ["center1"], max_links=2)
    assert len(result) == 2
    # center1 相关的应该排在前面
    assert result[0]["source"] == "center1"
