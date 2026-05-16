"""
知识图谱查询模块 - 通过 SiliconFlow embedding + Chroma 向量检索 + Neo4j 查询
流程：自然语言/语义数组 -> SiliconFlow embedding -> Chroma 节点检索 -> Neo4j 子图查询 -> 返回 JSON 节点/关系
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
MAX_GRAPH_NODES = int(getenv("KG_MAX_GRAPH_NODES", "80"))
MIN_COMPONENT_NODES = int(getenv("KG_MIN_COMPONENT_NODES", "2"))

TYPE_RANK_WEIGHTS = {
    "主题": 120,
    "课程总目标": 105,
    "学科": 100,
    "学段": 96,
    "主题活动": 92,
    "学习领域": 88,
    "课程模块": 84,
    "内容模块": 80,
    "学科大概念": 76,
    "学习主题": 72,
    "年级课程": 68,
    "核心素养": 64,
    "素养目标": 60,
    "核心知识点": 56,
    "课程内容": 52,
    "知识点": 48,
    "学情特点": 44,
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


def _fetch_subgraph_by_source_ids(source_ids: list[str]) -> dict[str, list[dict]]:
    if not source_ids:
        return {"nodes": [], "links": []}

    rows = _execute_read(
        """
        MATCH (seed)
        WHERE seed.id IN $source_ids
        OPTIONAL MATCH (seed)-[r]-(neighbor)
        WHERE neighbor.id IS NOT NULL
        RETURN
          elementId(seed) AS seed_element_id,
          labels(seed) AS seed_labels,
          properties(seed) AS seed_properties,
          elementId(neighbor) AS neighbor_element_id,
          labels(neighbor) AS neighbor_labels,
          properties(neighbor) AS neighbor_properties,
          elementId(r) AS relationship_element_id,
          type(r) AS relationship_type,
          properties(r) AS relationship_properties,
          startNode(r).id AS relationship_source_id,
          endNode(r).id AS relationship_target_id
        """,
        source_ids=source_ids,
    )

    nodes_map: dict[str, dict] = {}
    links_map: dict[tuple[str, str, str], dict] = {}

    for row in rows:
        seed_node = _format_node(
            {
                "element_id": row.get("seed_element_id"),
                "labels": row.get("seed_labels"),
                "properties": row.get("seed_properties"),
            }
        )
        nodes_map[seed_node["id"]] = seed_node

        neighbor_props = row.get("neighbor_properties")
        rel_props = row.get("relationship_properties") or {}
        source_id = row.get("relationship_source_id")
        target_id = row.get("relationship_target_id")
        rel_type = rel_props.get("label") or row.get("relationship_type")

        if not (neighbor_props and source_id and target_id and rel_type):
            continue

        neighbor_node = _format_node(
            {
                "element_id": row.get("neighbor_element_id"),
                "labels": row.get("neighbor_labels"),
                "properties": neighbor_props,
            }
        )
        nodes_map[neighbor_node["id"]] = neighbor_node

        link_key = (source_id, target_id, rel_type)
        if link_key not in links_map:
            links_map[link_key] = {
                "id": row.get("relationship_element_id"),
                "source": source_id,
                "target": target_id,
                "type": rel_type,
                "desc": rel_props.get("description") or rel_props.get("desc") or "",
                "properties": rel_props,
            }

    return {"nodes": list(nodes_map.values()), "links": list(links_map.values())}


def _graph_density(node_count: int, link_count: int) -> float:
    if node_count <= 1:
        return 0.0
    return link_count / ((node_count * (node_count - 1)) / 2)


def _node_rank(node: dict, degree: int, seed_ids: set[str]) -> float:
    type_weight = TYPE_RANK_WEIGHTS.get(node.get("type", ""), 40)
    seed_weight = 60 if node.get("id") in seed_ids else 0
    desc = node.get("desc") or ""
    description_weight = min(len(desc) / 30, 8) if desc else 0
    return type_weight + seed_weight + degree * 14 + description_weight


def _optimize_subgraph(
    subgraph: dict[str, list[dict]],
    seed_ids: set[str],
    max_nodes: int = MAX_GRAPH_NODES,
) -> dict:
    raw_nodes = subgraph["nodes"]
    raw_links = subgraph["links"]
    raw_node_map = {node["id"]: node for node in raw_nodes if node.get("id")}
    valid_links = [
        link
        for link in raw_links
        if link.get("source") in raw_node_map and link.get("target") in raw_node_map
    ]

    if not valid_links:
        return {
            "nodes": [],
            "links": [],
            "graphStats": {
                "rawNodeCount": len(raw_nodes),
                "rawLinkCount": len(raw_links),
                "renderedNodeCount": 0,
                "renderedLinkCount": 0,
                "componentCount": len(raw_nodes),
                "density": 0.0,
                "maxGraphNodes": max_nodes,
                "strategy": "connected-components-node-rank-density-no-isolates",
                "droppedIsolatedNodeCount": len(raw_nodes),
            },
        }

    adjacency: dict[str, set[str]] = {node_id: set() for node_id in raw_node_map}
    degree_map: dict[str, int] = {node_id: 0 for node_id in raw_node_map}
    for link in valid_links:
        source = link["source"]
        target = link["target"]
        adjacency[source].add(target)
        adjacency[target].add(source)
        degree_map[source] += 1
        degree_map[target] += 1

    visited: set[str] = set()
    components: list[list[str]] = []
    for node_id in raw_node_map:
        if node_id in visited:
            continue
        queue = [node_id]
        component: list[str] = []
        visited.add(node_id)
        while queue:
            current = queue.pop(0)
            component.append(current)
            for next_id in adjacency.get(current, set()):
                if next_id not in visited:
                    visited.add(next_id)
                    queue.append(next_id)
        components.append(component)

    ranked_components = []
    for component in components:
        if len(component) < MIN_COMPONENT_NODES and len(components) > 1:
            continue
        score = sum(
            _node_rank(raw_node_map[node_id], degree_map.get(node_id, 0), seed_ids)
            for node_id in component
        )
        ranked_components.append({"ids": component, "score": score})

    ranked_components.sort(key=lambda item: (len(item["ids"]), item["score"]), reverse=True)

    selected_ids: set[str] = set()
    for component in ranked_components:
        if len(selected_ids) >= max_nodes:
            break
        ranked_ids = sorted(
            component["ids"],
            key=lambda node_id: _node_rank(
                raw_node_map[node_id], degree_map.get(node_id, 0), seed_ids
            ),
            reverse=True,
        )
        for node_id in ranked_ids:
            if len(selected_ids) < max_nodes:
                selected_ids.add(node_id)

    connected_node_ids = {node_id for node_id, degree in degree_map.items() if degree > 0}
    selected_ids &= connected_node_ids

    links = [
        link
        for link in valid_links
        if link.get("source") in selected_ids and link.get("target") in selected_ids
    ]
    linked_node_ids = {
        node_id
        for link in links
        for node_id in (link.get("source"), link.get("target"))
        if node_id
    }
    nodes = [node for node in raw_nodes if node.get("id") in linked_node_ids]
    density = _graph_density(len(nodes), len(links))

    return {
        "nodes": nodes,
        "links": links,
        "graphStats": {
            "rawNodeCount": len(raw_nodes),
            "rawLinkCount": len(raw_links),
            "renderedNodeCount": len(nodes),
            "renderedLinkCount": len(links),
            "componentCount": len(components),
            "density": density,
            "maxGraphNodes": max_nodes,
            "strategy": "connected-components-node-rank-density-no-isolates",
            "droppedIsolatedNodeCount": len(raw_nodes) - len(nodes),
        },
    }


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

        source_ids_to_fetch = set()

        if chroma_results["documents"] and chroma_results["documents"][0]:
            for i in range(len(chroma_results["documents"][0])):
                meta = chroma_results["metadatas"][0][i]
                if meta.get("kind") == "node":
                    source_id = meta.get("source_id")
                    if source_id:
                        source_ids_to_fetch.add(source_id)

        subgraph = _fetch_subgraph_by_source_ids(list(source_ids_to_fetch))
        optimized = _optimize_subgraph(subgraph, source_ids_to_fetch)

        query_result = {
            "query": query_text,
            "nodes": optimized["nodes"],
            "links": optimized["links"],
            "graphStats": optimized["graphStats"],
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
