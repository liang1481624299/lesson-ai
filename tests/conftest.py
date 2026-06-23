"""
公共 fixture — mock 所有外部依赖，提供 TestClient

关键：main.py 的单例（mongo_conn, chroma_kg_conn, auth_manager 等）
在 import 时就已创建，所以必须 patch 实例属性，不能只 patch 类。
"""

import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import MagicMock, patch

import pytest

# 确保 backend 根目录在 sys.path 中
_backend_root = str(Path(__file__).resolve().parent.parent)
if _backend_root not in sys.path:
    sys.path.insert(0, _backend_root)

# ── 使用临时 SQLite，避免跨次运行数据污染 ──────────────────────────
_tmp_dir = tempfile.mkdtemp(prefix="ges_test_")
_test_db_path = os.path.join(_tmp_dir, "user_auth.db")
os.environ["USER_AUTH_DB_PATH"] = _test_db_path

# ── 环境变量 ──────────────────────────────────────────────────────
os.environ.setdefault("ZHIPUAI_API_KEY", "test-key-for-testing")
os.environ.setdefault("SILICONFLOW_API_KEY", "test-sf-key")
os.environ.setdefault("NEO4J_URI", "bolt://mock:7687")
os.environ.setdefault("NEO4J_USERNAME", "neo4j")
os.environ.setdefault("NEO4J_PASSWORD", "test-password")
os.environ.setdefault("MONGODB_URI", "mongodb://mock:27017")
os.environ.setdefault("MONGODB_DB", "test_db")
os.environ.setdefault("CHROMA_PERSIST_DIR", "/tmp/test_chroma_kg")
os.environ.setdefault("CHROMA_RESOURCE_PERSIST_DIR", "/tmp/test_chroma_res")


# ── 内存 dict 模拟 MongoDB 集合 ───────────────────────────────────


class _FakeCursor:
    """模拟 pymongo cursor，支持链式 .sort()"""

    def __init__(self, docs: list[dict]):
        self._docs = list(docs)

    def sort(self, key, direction=-1):
        self._docs.sort(key=lambda d: d.get(key, ""), reverse=direction == -1)
        return self

    def __iter__(self):
        return iter(self._docs)

    def __len__(self):
        return len(self._docs)


class _FakeCollection:
    """用内存 dict 模拟 pymongo 集合的基本操作"""

    def __init__(self):
        self._store: dict[str, dict] = {}
        self._counter = 0

    def insert_one(self, doc):
        self._counter += 1
        # 生成合法的 24 位 hex 字符串（模拟 ObjectId）
        hex_id = f"{self._counter:024x}"
        doc_id = doc.get("_id", hex_id)
        doc["_id"] = doc_id
        self._store[str(doc_id)] = doc
        return MagicMock(inserted_id=doc_id)

    def find(self, query=None):
        if query is None:
            docs = list(self._store.values())
        else:
            docs = [
                doc
                for doc in self._store.values()
                if all(doc.get(k) == v for k, v in query.items())
            ]
        return _FakeCursor(docs)

    def find_one(self, query):
        if query is None:
            return None
        for doc in self._store.values():
            match = True
            for k, v in query.items():
                doc_val = doc.get(k)
                # 统一转 str 比较（兼容 ObjectId / str 混合场景）
                if str(doc_val) != str(v):
                    match = False
                    break
            if match:
                return doc
        # 如果按条件没找到，且 query 中有 _id，尝试直接 key 查找
        if "_id" in query:
            key = str(query["_id"])
            if key in self._store:
                return self._store[key]
        return None

    def update_one(self, query, update):
        doc = self.find_one(query)
        if doc is None:
            return MagicMock(matched_count=0)
        if "$set" in update:
            doc.update(update["$set"])
        if "$inc" in update:
            for k, v in update["$inc"].items():
                doc[k] = doc.get(k, 0) + v
        if "$push" in update:
            for k, v in update["$push"].items():
                doc.setdefault(k, []).append(v)
        return MagicMock(matched_count=1)

    def delete_one(self, query):
        doc = self.find_one(query)
        if doc:
            self._store.pop(str(doc["_id"]), None)
            return MagicMock(deleted_count=1)
        return MagicMock(deleted_count=0)


# ── 全局 mock 实例 ────────────────────────────────────────────────

_fake_plans = _FakeCollection()
_fake_cases = _FakeCollection()


# ── import main 并直接 patch 实例属性 ─────────────────────────────

import main  # noqa: E402

# patch mongo_conn 实例（Routes 直接访问 mongo_conn.plans_collection 等）
main.mongo_conn.plans_collection = _fake_plans
main.mongo_conn.cases_collection = _fake_cases
main.mongo_conn.client = MagicMock()
main.mongo_conn.db = MagicMock()

# patch chroma 实例
main.chroma_kg_conn.client = MagicMock()
main.chroma_resource_conn.client = MagicMock()

# patch neo4j_conn
main.neo4j_conn.is_configured = MagicMock(return_value=False)


# ── pytest fixture ────────────────────────────────────────────────


@pytest.fixture(scope="session")
def app():
    yield main.app


@pytest.fixture()
def client(app):
    from fastapi.testclient import TestClient

    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def _clean_collections():
    """每个测试前清空 MongoDB mock 数据"""
    _fake_plans._store.clear()
    _fake_plans._counter = 0
    _fake_cases._store.clear()
    _fake_cases._counter = 0
    yield


@pytest.fixture()
def fake_plans():
    return _fake_plans


@pytest.fixture()
def fake_cases():
    return _fake_cases


@pytest.fixture()
def mock_zhipuai():
    with patch("main.ZhipuAI") as MockAI:
        yield MockAI


@pytest.fixture()
def mock_kg_query():
    with patch("main.kg_query") as mock:
        yield mock
