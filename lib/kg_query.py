"""
知识图谱查询模块 - 通过 SiliconFlow embedding + Chroma 向量检索 + Neo4j 查询
流程：自然语言/语义数组 -> SiliconFlow embedding -> Chroma 检索 -> 按 Neo4j id 查询 -> 返回 JSON 节点/关系
"""

from os import getenv
from os.path import abspath, dirname, join

from chromadb import PersistentClient
from dotenv import load_dotenv
from neo4j import GraphDatabase
from requests import post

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
MAX_CENTER_NODES = 3
MAX_SUBGRAPH_LINKS = 30
NODE_TYPE_PRIORITY = {
    "主题": 8,
    "项目": 7,
    "学科": 6,
    "核心概念": 5,
    "大概念": 5,
    "核心素养": 4,
    "知识点": 3,
}
RELATION_TYPE_PRIORITY = {
    "包含": 8,
    "涵盖": 7,
    "涉及": 6,
    "要掌握": 5,
    "学习内容涉及知识点": 4,
    "课程内容涉及知识点": 4,
}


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
            resp = post(SILICONFLOW_EMBED_URL, json=payload, headers=headers, timeout=15)
            resp.raise_for_status()
            emb = resp.json()["data"][0]["embedding"]
            print(
                f"[KG] embedding: provider=siliconflow model={SILICONFLOW_MODEL} dim={len(emb)}",
                flush=True,
            )
            return emb
        except Exception as e:
            print(f"[KG] SiliconFlow embedding 失败，回退到智谱 AI：{e}", flush=True)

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
    emb = resp.json()["data"][0]["embedding"]
    print(f"[KG] embedding: provider=zhipuai model={ZHIPUAI_MODEL} dim={len(emb)}", flush=True)
    return emb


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


def _format_relationship(row: dict, distance: float | None = None, hop: int | None = None) -> dict:
    props = row.get("properties") or {}
    rel_type = props.get("label") or row.get("type") or ""
    link = {
        "id": props.get("id") or row.get("element_id") or "",
        "neo4jElementId": row.get("element_id"),
        "type": rel_type,
        "label": rel_type,
        "desc": props.get("description") or props.get("desc") or "",
        "source": row.get("source_id") or "",
        "target": row.get("target_id") or "",
        "sourceLabel": row.get("source_label") or "",
        "targetLabel": row.get("target_label") or "",
        "properties": props,
    }
    if distance is not None:
        link["distance"] = distance
    if hop is not None:
        link["hop"] = hop
    return link


def _execute_read(query: str, **params) -> list[dict]:
    """复用 neo4j_client 单例 driver，避免每次查询新建连接。"""

    def _fallback():
        """回退：创建临时连接执行查询。"""
        if not (NEO4J_URI and NEO4J_USER and NEO4J_PASSWORD):
            raise ValueError("Neo4j 环境变量未完整配置，无法创建回退连接")
        tmp_driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
        try:
            with tmp_driver.session() as session:
                result = session.run(query, **params)
                return [dict(r) for r in result]
        finally:
            tmp_driver.close()

    try:
        from lib.neo4j_client import neo4j_conn

        driver = neo4j_conn.get_driver()
        # 使用单例 driver 执行查询（若连接已失效，session() 会抛异常进入 fallback）
        with driver.session() as session:
            result = session.run(query, **params)
            return [dict(r) for r in result]
    except (ValueError, Exception) as e:
        print(f"[KG] Neo4j 单例连接不可用，回退到临时连接：{e}", flush=True)
        return _fallback()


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


def _relationship_key(link: dict) -> tuple:
    return (link.get("source"), link.get("target"), link.get("type"))


def _dedupe_relationships(relationships: list[dict]) -> list[dict]:
    deduped = []
    seen = set()
    for relationship in relationships:
        key = _relationship_key(relationship)
        if not all(key):
            key = (relationship.get("id"),)
        if key in seen:
            continue
        seen.add(key)
        deduped.append(relationship)
    return deduped


def _type_priority(value: str, priorities: dict[str, int]) -> int:
    if not value:
        return 0
    if value in priorities:
        return priorities[value]
    for key, priority in priorities.items():
        if key in value:
            return priority
    return 1


def _log_chroma_hit(query_text: str, meta: dict, distance: float | None) -> None:
    if meta.get("kind") == "relationship":
        print(
            "[KG Chroma Hit] "
            f"query={query_text} distance={distance} "
            f"{meta.get('source_label')} -[{meta.get('relation_label') or meta.get('relation_type')}]-> {meta.get('target_label')}",
            flush=True,
        )
        return
    print(
        "[KG Chroma Hit] "
        f"query={query_text} distance={distance} "
        f"node={meta.get('label')} type={meta.get('type')}",
        flush=True,
    )


def _select_center_node_ids(chroma_matches: list[dict], limit: int = MAX_CENTER_NODES) -> list[str]:
    scores: dict[str, float] = {}
    for match in chroma_matches:
        meta = match["meta"]
        distance = match.get("distance")
        similarity_score = 1 / (1 + distance) if isinstance(distance, int | float) else 1

        if meta.get("kind") == "relationship":
            endpoints = [
                (meta.get("source_id"), meta.get("source_type")),
                (meta.get("target_id"), meta.get("target_type")),
            ]
            for node_id, node_type in endpoints:
                if not node_id:
                    continue
                scores[node_id] = (
                    scores.get(node_id, 0)
                    + similarity_score
                    + _type_priority(node_type or "", NODE_TYPE_PRIORITY)
                )
        elif meta.get("kind") == "node" and meta.get("source_id"):
            node_type = meta.get("type") or ""
            node_id = meta["source_id"]
            scores[node_id] = (
                scores.get(node_id, 0)
                + similarity_score
                + _type_priority(node_type, NODE_TYPE_PRIORITY)
            )

    return [
        node_id
        for node_id, _ in sorted(scores.items(), key=lambda item: item[1], reverse=True)[:limit]
    ]


def _fetch_subgraph_by_center_ids(
    center_ids: list[str], max_links: int = MAX_SUBGRAPH_LINKS
) -> dict:
    if not center_ids:
        return {"nodes": [], "links": []}

    rows = _execute_read(
        """
        MATCH (center)
        WHERE center.id IN $center_ids
        MATCH path=(center)-[*1..2]-(neighbor)
        WITH relationships(path) AS rels, nodes(path) AS path_nodes, length(path) AS hop
        UNWIND rels AS r
        WITH DISTINCT r, hop
        WITH r, min(hop) AS hop
        MATCH (source)-[r]->(target)
        RETURN elementId(r) AS element_id,
               type(r) AS type,
               properties(r) AS properties,
               source.id AS source_id,
               target.id AS target_id,
               coalesce(source.label, source.name, source.title, source.id) AS source_label,
               coalesce(target.label, target.name, target.title, target.id) AS target_label,
               labels(source) AS source_labels,
               labels(target) AS target_labels,
               properties(source) AS source_properties,
               properties(target) AS target_properties,
               hop AS hop
        LIMIT $limit
        """,
        center_ids=center_ids,
        limit=max_links * 3,
    )

    nodes_map = {}
    links = []
    for row in rows:
        source_row = {
            "element_id": row.get("source_id"),
            "labels": row.get("source_labels"),
            "properties": row.get("source_properties"),
        }
        target_row = {
            "element_id": row.get("target_id"),
            "labels": row.get("target_labels"),
            "properties": row.get("target_properties"),
        }
        source_node = _format_node(source_row)
        target_node = _format_node(target_row)
        if source_node.get("id"):
            nodes_map[source_node["id"]] = source_node
        if target_node.get("id"):
            nodes_map[target_node["id"]] = target_node
        links.append(_format_relationship(row, hop=row.get("hop")))

    links = _rank_and_trim_relationships(_dedupe_relationships(links), center_ids, max_links)
    linked_node_ids = {link.get("source") for link in links} | {
        link.get("target") for link in links
    }
    nodes = [node for node_id, node in nodes_map.items() if node_id in linked_node_ids]
    return {"nodes": nodes, "links": links}


def _rank_and_trim_relationships(
    relationships: list[dict], center_ids: list[str], max_links: int
) -> list[dict]:
    center_set = set(center_ids)

    def score(link: dict) -> tuple:
        endpoint_score = int(link.get("source") in center_set) + int(
            link.get("target") in center_set
        )
        relation_score = _type_priority(link.get("type") or "", RELATION_TYPE_PRIORITY)
        distance = link.get("distance")
        distance_score = -(distance or 0) if isinstance(distance, int | float) else 0
        hop_score = -(link.get("hop") or 1)
        return (endpoint_score, relation_score, hop_score, distance_score)

    return sorted(relationships, key=score, reverse=True)[:max_links]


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
    try:
        col = client.get_collection(COLLECTION_KG)
    except Exception as e:
        print(f"[KG] 获取 Chroma 集合失败: {e}", flush=True)
        raise ValueError(
            f"无法获取知识图谱集合 '{COLLECTION_KG}'，请检查 ChromaDB 是否已初始化。\n原始错误: {e}"
        )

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
        chroma_matches = []

        if chroma_results["documents"] and chroma_results["documents"][0]:
            for i in range(len(chroma_results["documents"][0])):
                meta = chroma_results["metadatas"][0][i]
                distance = None
                if chroma_results.get("distances") and chroma_results["distances"][0]:
                    distance = chroma_results["distances"][0][i]
                chroma_matches.append({"meta": meta, "distance": distance})
                _log_chroma_hit(query_text, meta, distance)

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

        center_ids = _select_center_node_ids(chroma_matches)
        print(f"[KG Centers] query={query_text} centers={center_ids}", flush=True)

        subgraph = _fetch_subgraph_by_center_ids(center_ids)
        relationships = _dedupe_relationships(relationships + subgraph["links"])
        relationships = _rank_and_trim_relationships(
            relationships,
            center_ids,
            MAX_SUBGRAPH_LINKS,
        )

        for node in subgraph["nodes"]:
            nodes_map[node["id"]] = node

        linked_node_ids = {link.get("source") for link in relationships} | {
            link.get("target") for link in relationships
        }
        source_ids_to_fetch.update(node_id for node_id in linked_node_ids if node_id)

        for node in _fetch_nodes_by_source_ids(list(source_ids_to_fetch)):
            nodes_map[node["id"]] = node

        nodes_map = {
            node_id: node
            for node_id, node in nodes_map.items()
            if node_id in linked_node_ids or node_id in source_ids_to_fetch
        }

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
    from json import dumps
    from sys import argv

    query = argv[1] if len(argv) > 1 else "汽车主题覆盖哪些学科"
    print(f"查询: {query}")
    print("=" * 60)

    result = query_single(query)
    print(dumps(result, ensure_ascii=False, indent=2))
