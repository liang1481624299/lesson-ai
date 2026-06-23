"""AI 聊天路由测试"""

from unittest.mock import MagicMock, patch

import pytest


def test_chat_sync_mode(client, mock_zhipuai):
    """同步模式：mock ZhipuAI 返回"""
    mock_resp = MagicMock()
    mock_resp.choices = [MagicMock(message=MagicMock(content="你好！我是 AI 助手。"))]
    mock_zhipuai.return_value.chat.completions.create.return_value = mock_resp

    resp = client.post(
        "/api/chat",
        json={"message": "你好", "model": "glm-4", "stream": False},
    )
    assert resp.status_code == 200
    assert "content" in resp.json()


def test_chat_sse_stream(client, mock_zhipuai):
    """流式模式：验证 SSE 格式"""

    def _make_chunk(text):
        chunk = MagicMock()
        chunk.choices = [MagicMock(delta=MagicMock(content=text))]
        return chunk

    mock_zhipuai.return_value.chat.completions.create.return_value = iter(
        [_make_chunk("你"), _make_chunk("好")]
    )

    resp = client.post(
        "/api/chat",
        json={"message": "你好", "model": "glm-4", "stream": True},
    )
    assert resp.status_code == 200
    text = resp.text
    assert "data:" in text
    assert "[DONE]" in text


def test_chat_api_key_missing(client):
    """API Key 缺失时应返回 500"""
    with patch("main.getenv", return_value=None):
        # 直接删除环境变量触发 get_api_key 失败
        with patch.dict("os.environ", {"ZHIPUAI_API_KEY": ""}, clear=False):
            resp = client.post(
                "/api/chat",
                json={"message": "test", "stream": False},
            )
            # 会返回 500（ValueError 被捕获）
            assert resp.status_code == 500


def test_chat_api_timeout(client, mock_zhipuai):
    """ZhipuAI 超时返回 500"""
    mock_zhipuai.return_value.chat.completions.create.side_effect = TimeoutError(
        "Connection timed out"
    )

    resp = client.post(
        "/api/chat",
        json={"message": "test", "stream": False},
    )
    assert resp.status_code == 500


def test_chat_api_401(client, mock_zhipuai):
    """Key 无效返回 500"""
    import httpx

    mock_zhipuai.return_value.chat.completions.create.side_effect = httpx.HTTPStatusError(
        "401 Unauthorized",
        request=httpx.Request("POST", "https://api.example.com"),
        response=httpx.Response(401),
    )

    resp = client.post(
        "/api/chat",
        json={"message": "test", "stream": False},
    )
    assert resp.status_code == 500
