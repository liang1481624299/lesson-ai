"""
知识图谱查询模块 - 通过 SiliconFlow embedding + Chroma 向量检索 + Neo4j 查询
流程：自然语言/语义数组 -> SiliconFlow embedding -> Chroma 检索 -> 解析 Cypher -> Neo4j 执行 -> 返回 JSON 节点/关系
"""

from os import getenv
from os.path import dirname, abspath, join
from re import search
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
SILICONFLOW_MODEL = "netease-youdao/bce-embedding-base_v1"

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


# ─────────────────────────── Cypher -> Neo4j ──────────────────────


def _build_query_cypher(rel_meta: dict) -> str | None:
    """将 CREATE 语句转换为查询语句，同时查询源节点和目标节点的完整数据。返回 None 表示无法转换。"""
    cypher_create = rel_meta.get("cypher", "")
    if not cypher_create:
        return None

    parts = cypher_create.split("CREATE")
    if len(parts) < 2:
        return None

    match_part = parts[0].strip()
    create_part = parts[1].strip().rstrip(";")

    rel_match = search(r"\((\w+)\)-\[:?(\w+)?\]?->\((\w+)\)", create_part)
    if not rel_match:
        return None

    src_var = rel_match.group(1)
    rel_name = rel_match.group(2)
    tgt_var = rel_match.group(3)

    return (
        f"{match_part} "
        f"MATCH ({src_var})-[r:{rel_name}]->({tgt_var}) "
        f"RETURN elementId({src_var}) AS source_id, "
        f"elementId({tgt_var}) AS target_id, "
        f"{src_var}.name AS source_name, "
        f"{tgt_var}.name AS target_name, "
        f"r.description AS relation_description, "
        f"labels({src_var}) AS source_labels, "
        f"labels({tgt_var}) AS target_labels, "
        f"properties({src_var}) AS source_properties, "
        f"properties({tgt_var}) AS target_properties"
    )


def _execute_cypher(cypher: str) -> list[dict]:
    """执行 Cypher 查询，返回结果列表。"""
    driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    try:
        with driver.session() as session:
            result = session.run(cypher)
            return [dict(r) for r in result]
    finally:
        driver.close()


# ─────────────────────────── 核心查询接口 ─────────────────────────


def query_knowledge_graph(queries: list[str], n_results: int = 2) -> list[dict]:
    """
    传入语义化查询数组，返回 Neo4j 节点/关系数据。

    Args:
        queries: 自然语言查询语句列表，如 ["汽车主题覆盖哪些学科", "摩擦力属于哪个学科"]
        n_results: 每个查询返回的匹配结果数（默认2）

    Returns:
        list[dict]: 每条查询对应的 Neo4j 查询结果列表
    """
    client = PersistentClient(path=CHROMA_PERSIST_DIR)
    col = client.get_collection(COLLECTION_CYPHER)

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

        # 3. 构建节点和关系数据
        nodes_map = {}  # 用 name 去重节点
        relationships = []

        if chroma_results["documents"] and chroma_results["documents"][0]:
            for i in range(len(chroma_results["documents"][0])):
                meta = chroma_results["metadatas"][0][i]

                # 4. 转换并执行 Neo4j 查询
                query_cypher = _build_query_cypher(meta)
                if query_cypher:
                    try:
                        neo4j_data = _execute_cypher(query_cypher)
                        if neo4j_data:
                            row = neo4j_data[0]
                            source_id = row.get("source_id")
                            target_id = row.get("target_id")
                            source_labels = row.get("source_labels", [])
                            target_labels = row.get("target_labels", [])
                            source_props = row.get("source_properties")
                            target_props = row.get("target_properties")
                            relation_desc = row.get("relation_description")
                            relation_type = meta.get("relation_type", "")

                            # 去重添加源节点
                            if (
                                source_props
                                and source_props.get("name") not in nodes_map
                            ):
                                nodes_map[source_props["name"]] = {
                                    "id": source_id,
                                    "label": source_props.get("name"),
                                    "type": source_labels[0] if source_labels else "",
                                    "desc": source_props.get("description", ""),
                                }

                            # 去重添加目标节点
                            if (
                                target_props
                                and target_props.get("name") not in nodes_map
                            ):
                                nodes_map[target_props["name"]] = {
                                    "id": target_id,
                                    "label": target_props.get("name"),
                                    "type": target_labels[0] if target_labels else "",
                                    "desc": target_props.get("description", ""),
                                }

                            # 添加关系
                            relationships.append(
                                {
                                    "type": relation_type,
                                    "decs": relation_desc,
                                    "source": source_id if source_id else "",
                                    "target": target_id if target_id else "",
                                }
                            )
                    except Exception:
                        pass

        query_result = {
            "query": query_text,
            "nodes": list(nodes_map.values()),
            "links": relationships,
        }

        results.append(query_result)

    return results


def query_single(text: str, n_results: int = 2) -> dict:
    """
    单条查询快捷方法。

    Args:
        text: 自然语言查询
        n_results: 返回匹配数（默认2）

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
