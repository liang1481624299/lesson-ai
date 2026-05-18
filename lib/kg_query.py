"""
知识图谱查询模块 - 通过 SiliconFlow embedding + Chroma 向量检索 + Neo4j 查询
流程：自然语言/语义数组 -> SiliconFlow embedding -> Chroma 检索 -> 按 Neo4j id 查询 -> 返回 JSON 节点/关系
"""

from os import getenv
from os.path import dirname, abspath, join
from requests import post
from dotenv import load_dotenv
from chromadb import PersistentClient
from neo4j import GraphDatabase

# 加载 .env 文件（使用绝对路径确保从任何目录执行都能找到）
_backend_dir = dirname(dirname(abspath(__file__)))
load_dotenv(join(_backend_dir, ".env"), override=False)

# ── Embedding 配置 ──────────────────────────────────────────────
# 优先 SiliconFlow，失败时回退到智谱 AI
SILICONFLOW_API_KEY = getenv("SILICONFLOW_API_KEY", "")
SILICONFLOW_EMBED_URL = "https://api.siliconflow.cn/v1/embeddings"
SILICONFLOW_MODEL = getenv("SILICONFLOW_MODEL", "Qwen/Qwen3-Embedding-4B")

ZHIPUAI_API_KEY = getenv("ZHIPUAI_API_KEY", "")
ZHIPUAI_EMBED_URL = "https://open.bigmodel.cn/api/paas/v4/embeddings"
ZHIPUAI_MODEL = "embedding-3"

# ── Chroma 持久化路径（确保使用绝对路径） ─────────────────────────
_chroma_env_dir = getenv("CHROMA_PERSIST_DIR")
if _chroma_env_dir:
    # 如果是相对路径，转换为绝对路径
    if (
        not _chroma_env_dir.startswith("/")
        and not _chroma_env_dir.startswith("\\")
        and len(_chroma_env_dir) > 1
        and _chroma_env_dir[1] != ":"
    ):
        CHROMA_PERSIST_DIR = join(_backend_dir, _chroma_env_dir)
    else:
        CHROMA_PERSIST_DIR = _chroma_env_dir
else:
    CHROMA_PERSIST_DIR = join(_backend_dir, "chroma_kg_db")

# ── Neo4j 配置 ────────────────────────────────────────────────────
NEO4J_URI = getenv("NEO4J_URI")
NEO4J_USER = getenv("NEO4J_USERNAME")
NEO4J_PASSWORD = getenv("NEO4J_PASSWORD")

# ── Chroma 集合名 ─────────────────────────────────────────────────
COLLECTION_KG = "knowledge_graph"
COLLECTION_CYPHER = "cypher_queries"


# ─────────────────────────── Embedding ────────────────────────────


def get_embedding(text: str) -> list[float]:
    """生成 embedding 向量，优先 SiliconFlow，失败时回退到智谱 AI。"""
    # 尝试 SiliconFlow
    if SILICONFLOW_API_KEY:
        try:
            headers = {
                "Authorization": f"Bearer {SILICONFLOW_API_KEY}",
                "Content-Type": "application/json",
            }
            payload = {"model": SILICONFLOW_MODEL, "input": text}
            resp = post(
                SILICONFLOW_EMBED_URL, json=payload, headers=headers, timeout=15
            )
            resp.raise_for_status()
            return resp.json()["data"][0]["embedding"]
        except Exception:
            pass

    # 回退到智谱 AI
    if not ZHIPUAI_API_KEY:
        raise ValueError("SILICONFLOW_API_KEY 和 ZHIPUAI_API_KEY 均未配置")

    headers = {
        "Authorization": f"Bearer {ZHIPUAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {"model": ZHIPUAI_MODEL, "input": text}
    resp = post(ZHIPUAI_EMBED_URL, json=payload, headers=headers, timeout=30)
    resp.raise_for_status()
    return resp.json()["data"][0]["embedding"]


def _node_label(props: dict) -> str:
    return props.get("label") or props.get("name") or props.get("title") or props.get("id") or ""


def _node_type(labels: list[str], props: dict) -> str:
    return props.get("type") or (labels[0] if labels else "")


def _format_node(row: dict) -> dict:
    props = row.get("properties") or {}
    labels = row.get("labels") or []
    node_id = props.get("id") or row.get("element_id")
    return {
        "id": node_id,
        "neo4jElementId": row.get("element_id"),
        "label": _node_label(props),
        "type": _node_type(labels, props),
        "desc": props.get("description") or props.get("desc") or "",
        "properties": props,
    }


def _execute_read(query: str, **params) -> list[dict]:
    driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    try:
        with driver.session() as session:
            result = session.run(query, **params)
            return [dict(r) for r in result]
    finally:
        driver.close()


def _fetch_nodes_by_source_ids(source_ids: list[str]) -> list[dict]:
    if not source_ids:
        return []
    rows = _execute_read(
        """
        MATCH (n)
        WHERE n.id IN $source_ids
        RETURN elementId(n) AS element_id, labels(n) AS labels, properties(n) AS properties
        """,
        source_ids=source_ids,
    )
    return [_format_node(row) for row in rows]


def _relationship_link(meta: dict, distance: float | None = None) -> dict:
    description = meta.get("description") or ""
    link = {
        "id": meta.get("neo4j_element_id") or meta.get("id") or "",
        "type": meta.get("relation_label") or meta.get("relation_type") or "",
        "desc": description,
        "source": meta.get("source_id") or "",
        "target": meta.get("target_id") or "",
        "sourceLabel": meta.get("source_label") or "",
        "targetLabel": meta.get("target_label") or "",
    }
    if distance is not None:
        link["distance"] = distance
    return link


# ─────────────────────────── 核心查询接口 ─────────────────────────


def query_knowledge_graph(queries: list[str], n_results: int = 5) -> list[dict]:
    """
    传入语义化查询数组，返回 Neo4j 节点/关系数据。

    Args:
        queries: 自然语言查询语句列表，如 ["汽车主题覆盖哪些学科", "摩擦力属于哪个学科"]
        n_results: 每个查询返回的匹配结果数

    Returns:
        list[dict]: 每条查询对应的 Neo4j 查询结果列表
    """
    client = PersistentClient(path=CHROMA_PERSIST_DIR)
    col = client.get_collection(COLLECTION_KG)

    results = []

    for query_text in queries:
        # 1. 生成 embedding
        query_embedding = get_embedding(query_text)

        # 2. Chroma 检索
        chroma_results = col.query(
            query_embeddings=[query_embedding],
            n_results=n_results,
            include=["documents", "metadatas", "distances"],
        )

        nodes_map = {}
        relationships = []
        source_ids_to_fetch = set()

        if chroma_results["documents"] and chroma_results["documents"][0]:
            for i in range(len(chroma_results["documents"][0])):
                meta = chroma_results["metadatas"][0][i]
                distance = None
                if chroma_results.get("distances") and chroma_results["distances"][0]:
                    distance = chroma_results["distances"][0][i]

                if meta.get("kind") == "node":
                    source_id = meta.get("source_id")
                    if source_id:
                        source_ids_to_fetch.add(source_id)
                elif meta.get("kind") == "relationship":
                    source_id = meta.get("source_id")
                    target_id = meta.get("target_id")
                    if source_id:
                        source_ids_to_fetch.add(source_id)
                    if target_id:
                        source_ids_to_fetch.add(target_id)
                    relationships.append(_relationship_link(meta, distance))

        for node in _fetch_nodes_by_source_ids(list(source_ids_to_fetch)):
            nodes_map[node["id"]] = node

        query_result = {
            "query": query_text,
            "nodes": list(nodes_map.values()),
            "links": relationships,
        }

        results.append(query_result)

    return results


def query_single(text: str, n_results: int = 5) -> dict:
    """
    单条查询快捷方法。

    Args:
        text: 自然语言查询
        n_results: 返回匹配数

    Returns:
        dict: 查询结果
    """
    results = query_knowledge_graph([text], n_results)
    return results[0] if results else {}


# ─────────────────────────── CLI 入口 ─────────────────────────────

if __name__ == "__main__":
    from sys import argv
    from json import dumps

    query = argv[1] if len(argv) > 1 else "汽车主题覆盖哪些学科"
    print(f"查询: {query}")
    print("=" * 60)

    result = query_single(query)
    print(dumps(result, ensure_ascii=False, indent=2))
