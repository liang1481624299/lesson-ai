"""
将知识图谱数据写入 Neo4j 数据库，同时将 Cypher 查询语句映射写入 Chroma。
流程：
1. 解析节点汇总.txt和关系汇总.txt
2. 写入 Neo4j（创建节点 + 创建关系）
3. 为每条关系生成语义化查询文本 + 对应 Cypher，写入 Chroma
   -> 用户用自然语言查询时，Chroma 返回最相关的 Cypher 语句
"""

import hashlib
import os
import re
import time
import requests
import chromadb
from dotenv import load_dotenv
from pathlib import Path
from neo4j import GraphDatabase

load_dotenv()

# ── Embedding 配置 ────────────────────────────────────────────────
ZHIPUAI_API_KEY = os.getenv("ZHIPUAI_API_KEY", "")
ZHIPUAI_EMBED_URL = "https://open.bigmodel.cn/api/paas/v4/embeddings"
ZHIPUAI_MODEL = "embedding-3"

SILICONFLOW_API_KEY = os.getenv("SILICONFLOW_API_KEY", "")
SILICONFLOW_EMBED_URL = "https://api.siliconflow.cn/v1/embeddings"
SILICONFLOW_MODEL = "netease-youdao/bce-embedding-base_v1"

EMBED_PROVIDER = os.getenv("EMBED_PROVIDER", "siliconflow")
_embed_provider: str = ""

# ── Neo4j 配置 ────────────────────────────────────────────────────
NEO4J_URI = os.getenv("NEO4J_URI")
NEO4J_USER = os.getenv("NEO4J_USERNAME")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD")

# ── Chroma 持久化目录 ──────────────────────────────────────────────
CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "../data/chroma")

# ── 文件路径 ───────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
NODES_FILE = os.path.join(BASE_DIR, "..", "..", "节点汇总.txt")
RELATIONS_FILE = os.path.join(BASE_DIR, "..", "..", "关系汇总.txt")


# ─────────────────────────── 1. 解析 ───────────────────────────────


def parse_nodes(filepath: str) -> list[dict]:
    nodes = []
    with open(filepath, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            parts = [p.strip() for p in line.split("|")]
            if len(parts) < 3:
                continue
            name, node_type, description = parts[0], parts[1], parts[2]
            cypher = parts[3] if len(parts) > 3 else ""
            nodes.append(
                {
                    "name": name,
                    "type": node_type,
                    "description": description,
                    "cypher": cypher,
                }
            )
    return nodes


def parse_relations(filepath: str) -> list[dict]:
    relations = []
    with open(filepath, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            parts = [p.strip() for p in line.split("|")]
            if len(parts) < 2:
                continue
            head_desc = parts[0]
            description = parts[1] if len(parts) > 1 else ""
            cypher = parts[2] if len(parts) > 2 else ""

            match = re.match(r"^(.+?)\s*-(\w+)->\s*(.+)$", head_desc)
            if match:
                source = match.group(1).strip()
                rel_type = match.group(2).strip()
                target = match.group(3).strip()
                relations.append(
                    {
                        "source": source,
                        "relation_type": rel_type,
                        "target": target,
                        "description": description,
                        "cypher": cypher,
                    }
                )
    return relations


# ─────────────────────────── 2. Embedding ──────────────────────────


def _call_siliconflow(text: str) -> list[float]:
    headers = {
        "Authorization": f"Bearer {SILICONFLOW_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {"model": SILICONFLOW_MODEL, "input": text}
    resp = requests.post(
        SILICONFLOW_EMBED_URL, json=payload, headers=headers, timeout=30
    )
    resp.raise_for_status()
    return resp.json()["data"][0]["embedding"]


def _call_zhipuai(text: str) -> list[float]:
    headers = {
        "Authorization": f"Bearer {ZHIPUAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {"model": ZHIPUAI_MODEL, "input": text}
    resp = requests.post(ZHIPUAI_EMBED_URL, json=payload, headers=headers, timeout=30)
    resp.raise_for_status()
    return resp.json()["data"][0]["embedding"]


def get_embedding(text: str) -> list[float]:
    max_retries = 3
    for attempt in range(max_retries):
        try:
            if _embed_provider == "siliconflow":
                return _call_siliconflow(text)
            else:
                return _call_zhipuai(text)
        except Exception as e:
            if attempt < max_retries - 1:
                time.sleep(2**attempt)
            else:
                raise


def _detect_provider() -> str:
    if EMBED_PROVIDER in ("siliconflow", "zhipuai"):
        if EMBED_PROVIDER == "siliconflow" and SILICONFLOW_API_KEY:
            try:
                _call_siliconflow("test")
                return "siliconflow"
            except Exception:
                pass
        if EMBED_PROVIDER == "zhipuai" and ZHIPUAI_API_KEY:
            try:
                _call_zhipuai("test")
                return "zhipuai"
            except Exception:
                if EMBED_PROVIDER == "zhipuai":
                    raise RuntimeError("Explicit provider ZhipuAI failed")

    if SILICONFLOW_API_KEY:
        try:
            _call_siliconflow("test")
            return "siliconflow"
        except Exception:
            pass

    if ZHIPUAI_API_KEY:
        try:
            _call_zhipuai("test")
            return "zhipuai"
        except Exception:
            pass

    raise RuntimeError("No embedding provider available")


# ─────────────────────────── 3. Neo4j 类型映射 ────────────────────

# 节点类型 -> Neo4j Label
TYPE_TO_LABEL = {
    "主题": "Theme",
    "学科": "Subject",
    "学段": "Stage",
    "年级": "Grade",
    "知识点": "KnowledgePoint",
    "核心素养": "CoreLiteracy",
}

# 关系类型 -> Neo4j Relationship Type
REL_TYPE_MAP = {
    "COVERS": "COVERS",
    "BELONGS_TO": "BELONGS_TO",
    "TAUGHT_AT": "TAUGHT_AT",
    "TAUGHT_IN_GRADE": "TAUGHT_IN_GRADE",
    "DEVELOPS": "DEVELOPS",
}


# ─────────────────────────── 4. 写入 Neo4j ────────────────────────


def write_nodes_to_neo4j(driver, nodes: list[dict]):
    """创建所有节点，确保幂等（MERGE）。"""
    with driver.session() as session:
        for node in nodes:
            label = TYPE_TO_LABEL.get(node["type"], node["type"])
            desc = node.get("description", "")
            query = f"MERGE (n:{label} {{name: $name}}) SET n.description = $desc"
            session.run(query, name=node["name"], desc=desc)
    print(f"  Wrote {len(nodes)} nodes to Neo4j")


def write_relations_to_neo4j(driver, relations: list[dict]):
    """创建所有关系，先确保节点存在。"""
    with driver.session() as session:
        for rel in relations:
            source_label = _find_node_label(rel["source"])
            target_label = _find_node_label(rel["target"])
            rel_type = REL_TYPE_MAP.get(rel["relation_type"], rel["relation_type"])

            # 确保源节点存在
            session.run(
                f"MERGE (s:{source_label} {{name: $name}})",
                name=rel["source"],
            )
            # 确保目标节点存在
            session.run(
                f"MERGE (t:{target_label} {{name: $name}})",
                name=rel["target"],
            )
            # 创建关系
            session.run(
                f"MATCH (s:{source_label} {{name: $src}}) "
                f"MATCH (t:{target_label} {{name: $tgt}}) "
                f"MERGE (s)-[r:{rel_type}]->(t) "
                f"SET r.description = $desc",
                src=rel["source"],
                tgt=rel["target"],
                desc=rel["description"],
            )
    print(f"  Wrote {len(relations)} relations to Neo4j")


def _find_node_label(name: str) -> str:
    """根据节点名称反查其类型 Label。"""
    # 从解析结果中查找
    nodes = parse_nodes(NODES_FILE)
    for n in nodes:
        if n["name"] == name:
            return TYPE_TO_LABEL.get(n["type"], n["type"])
    # 默认回退
    return "Entity"


# ─────────────────────────── 5. 写入 Chroma (Cypher 映射) ─────────


def build_cypher_semantic_text(rel: dict) -> str:
    """为关系构建语义化查询文本，用于自然语言匹配 Cypher。

    包含多种可能的自然语言问法，提高检索命中率。
    """
    lines = []

    # 核心描述
    lines.append(
        f"查询: {rel['source']} 与 {rel['target']} 之间的 {rel['relation_type']} 关系"
    )
    lines.append(f"描述: {rel['description']}")

    # 多种自然语言问法
    lines.append("可能的自然语言查询:")

    if rel["relation_type"] == "COVERS":
        lines.append(f"  - {rel['source']}主题覆盖哪些学科")
        lines.append(f"  - {rel['source']}涉及{rel['target']}学科的内容")
        lines.append(f"  - {rel['target']}在{rel['source']}主题中的教学应用")
    elif rel["relation_type"] == "BELONGS_TO":
        lines.append(f"  - {rel['source']}属于哪个学科")
        lines.append(f"  - {rel['source']}是哪个学科的知识")
        lines.append(f"  - {rel['target']}学科包含哪些知识点")
    elif rel["relation_type"] == "TAUGHT_AT":
        lines.append(f"  - {rel['source']}在哪个学段教学")
        lines.append(f"  - {rel['target']}学段教授哪些知识")
        lines.append(f"  - {rel['source']}的教学阶段")
    elif rel["relation_type"] == "TAUGHT_IN_GRADE":
        lines.append(f"  - {rel['source']}在几年级教学")
        lines.append(f"  - {rel['target']}教授哪些知识点")
        lines.append(f"  - {rel['source']}的授课年级")
    elif rel["relation_type"] == "DEVELOPS":
        lines.append(f"  - {rel['source']}培养什么核心素养")
        lines.append(f"  - {rel['source']}发展学生的哪些能力")
        lines.append(f"  - {rel['target']}通过哪些知识点培养")
    else:
        lines.append(f"  - {rel['source']}和{rel['target']}的关系")
        lines.append(f"  - 查询{rel['relation_type']}关系")

    # 附加 Cypher 语句
    lines.append(f"Cypher: {rel['cypher']}")

    return "\n".join(lines)


def main():
    global _embed_provider

    print("=" * 60)
    print("  Knowledge Graph -> Neo4j + Chroma Build")
    print("=" * 60)

    # Detect embedding provider
    print("\nDetecting embedding provider...")
    _embed_provider = _detect_provider()
    print(f"  Provider: {_embed_provider}")

    # Parse data
    print("\nParsing data files...")
    nodes = parse_nodes(NODES_FILE)
    relations = parse_relations(RELATIONS_FILE)
    print(f"  Nodes: {len(nodes)}")
    print(f"  Relations: {len(relations)}")

    # ── 写入 Neo4j ────────────────────────────────────────────
    print("\n--- Writing to Neo4j ---")
    driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    try:
        driver.verify_connectivity()
        print("  Connected to Neo4j")

        # 清空现有数据（可选，确保干净导入）
        with driver.session() as session:
            session.run("MATCH (n) DETACH DELETE n")
        print("  Cleared existing data")

        write_nodes_to_neo4j(driver, nodes)
        write_relations_to_neo4j(driver, relations)

        # 验证
        with driver.session() as session:
            node_count = session.run("MATCH (n) RETURN count(n) AS cnt").single()["cnt"]
            rel_count = session.run("MATCH ()-[r]->() RETURN count(r) AS cnt").single()[
                "cnt"
            ]
        print(f"  Verification - Nodes: {node_count}, Relations: {rel_count}")

    finally:
        driver.close()

    # ── 写入 Chroma ───────────────────────────────────────────
    print("\n--- Writing Cypher mappings to Chroma ---")
    Path(CHROMA_PERSIST_DIR).mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)

    collection_name = "cypher_queries"
    try:
        client.delete_collection(collection_name)
        print(f"  Deleted old collection: {collection_name}")
    except Exception:
        pass

    collection = client.create_collection(
        name=collection_name,
        metadata={"description": "自然语言到Cypher查询的语义映射"},
    )

    ids, documents, metadatas, embeddings = [], [], [], []

    for idx, rel in enumerate(relations, 1):
        semantic_text = build_cypher_semantic_text(rel)
        doc_id = hashlib.md5(
            f"{rel['source']}_{rel['relation_type']}_{rel['target']}".encode("utf-8")
        ).hexdigest()

        print(
            f"  [{idx}/{len(relations)}] {rel['source']} -{rel['relation_type']}-> {rel['target']}"
        )

        embedding = get_embedding(semantic_text)

        ids.append(doc_id)
        documents.append(semantic_text)
        metadatas.append(
            {
                "source": rel["source"],
                "target": rel["target"],
                "relation_type": rel["relation_type"],
                "cypher": rel["cypher"],
            }
        )
        embeddings.append(embedding)

        if len(ids) >= 10 or idx == len(relations):
            collection.add(
                ids=ids,
                documents=documents,
                metadatas=metadatas,
                embeddings=embeddings,
            )
            print(f"    -> Batch wrote {len(ids)} records")
            ids, documents, metadatas, embeddings = [], [], [], []
            time.sleep(0.3)

    total = collection.count()
    print(f"\nDone! Chroma cypher_queries: {total} records")
    print(f"Persist directory: {os.path.abspath(CHROMA_PERSIST_DIR)}")

    # ── 验证查询流程 ──────────────────────────────────────────
    print("\n--- Query Flow Test ---")
    test_queries = [
        "汽车主题覆盖哪些学科",
        "摩擦力属于哪个学科",
        "牛顿第二定律在哪个学段教学",
        "传感器与自动驾驶逻辑培养什么素养",
        "汽车外观设计在几年级授课",
    ]

    for q in test_queries:
        print(f"\nQuery: {q}")
        q_emb = get_embedding(q)
        results = collection.query(
            query_embeddings=[q_emb],
            n_results=1,
            include=["documents", "metadatas", "distances"],
        )
        if results["documents"][0]:
            meta = results["metadatas"][0][0]
            dist = results["distances"][0][0]
            print(
                f"  Match: {meta['source']} -{meta['relation_type']}-> {meta['target']}"
            )
            print(f"  Distance: {dist:.4f}")
            print(f"  Cypher: {meta['cypher']}")

    print("\n" + "=" * 60)


if __name__ == "__main__":
    main()
