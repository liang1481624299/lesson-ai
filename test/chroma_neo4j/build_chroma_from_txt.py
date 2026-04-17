"""
从节点汇总.txt和关系汇总.txt构建Chroma向量数据库。
- 优先使用 SiliconFlow embedding，失败时自动回退到智谱 AI
- 将每个节点及其关联关系组装成语义化文本后写入Chroma
"""

import hashlib
import os
import re
import time
import requests
import chromadb
from dotenv import load_dotenv
from pathlib import Path

load_dotenv()

# ── Embedding 配置 ────────────────────────────────────────────────
# SiliconFlow
SILICONFLOW_API_KEY = os.getenv("SILICONFLOW_API_KEY", "")
SILICONFLOW_EMBED_URL = "https://api.siliconflow.cn/v1/embeddings"
SILICONFLOW_MODEL = "netease-youdao/bce-embedding-base_v1"

# Zhipu AI (fallback)
ZHIPUAI_API_KEY = os.getenv("ZHIPUAI_API_KEY", "")
ZHIPUAI_EMBED_URL = "https://open.bigmodel.cn/api/paas/v4/embeddings"
ZHIPUAI_MODEL = "embedding-3"

# 选择使用的 provider: "siliconflow" / "zhipuai" / "auto"
EMBED_PROVIDER = os.getenv("EMBED_PROVIDER", "auto")

# 全局 embedding provider (启动时检测确定，保证维度一致)
_embed_provider: str = ""

# ── Chroma 持久化目录 ──────────────────────────────────────────────
CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "./chroma_kg_db")

# ── 文件路径 ───────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
NODES_FILE = os.path.join(BASE_DIR, "..", "节点汇总.txt")
RELATIONS_FILE = os.path.join(BASE_DIR, "..", "关系汇总.txt")


# ─────────────────────────── 1. 解析 ───────────────────────────────

def parse_nodes(filepath: str) -> list[dict]:
    """解析节点汇总.txt
    格式: 名称 | 类型 | 描述 | Cypher语句
    """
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
            nodes.append({
                "name": name,
                "type": node_type,
                "description": description,
                "cypher": cypher,
            })
    return nodes


def parse_relations(filepath: str) -> list[dict]:
    """解析关系汇总.txt
    格式: 源节点 -关系类型-> 目标节点 | 描述 | Cypher语句
    """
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

            # 解析 "源 -REL-> 目标"
            match = re.match(r"^(.+?)\s*-(\w+)->\s*(.+)$", head_desc)
            if match:
                source = match.group(1).strip()
                rel_type = match.group(2).strip()
                target = match.group(3).strip()
                relations.append({
                    "source": source,
                    "relation_type": rel_type,
                    "target": target,
                    "description": description,
                    "cypher": cypher,
                })
    return relations


# ─────────────────────────── 2. 语义化文本组装 ─────────────────────

def build_semantic_text(node: dict, related_rels: list[dict]) -> str:
    """为单个节点组装语义化文本，包含节点自身信息和关联关系。"""
    lines = []

    # 节点基本信息
    lines.append(f"[{node['type']}] {node['name']}")
    if node["description"]:
        lines.append(f"描述: {node['description']}")

    # 关联关系
    if related_rels:
        lines.append("关联关系:")
        for rel in related_rels:
            if rel["source"] == node["name"]:
                lines.append(
                    f"  - {rel['relation_type']} -> {rel['target']}: {rel['description']}"
                )
            elif rel["target"] == node["name"]:
                lines.append(
                    f"  - <- {rel['relation_type']} from {rel['source']}: {rel['description']}"
                )

    return "\n".join(lines)


# ─────────────────────────── 3. Embedding 调用 ─────────────────────

def _call_siliconflow(text: str) -> list[float]:
    """调用 SiliconFlow 生成 embedding。"""
    headers = {
        "Authorization": f"Bearer {SILICONFLOW_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {"model": SILICONFLOW_MODEL, "input": text}
    resp = requests.post(SILICONFLOW_EMBED_URL, json=payload, headers=headers, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    return data["data"][0]["embedding"]


def _call_zhipuai(text: str) -> list[float]:
    """调用智谱 AI 生成 embedding。"""
    headers = {
        "Authorization": f"Bearer {ZHIPUAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {"model": ZHIPUAI_MODEL, "input": text}
    resp = requests.post(ZHIPUAI_EMBED_URL, json=payload, headers=headers, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    return data["data"][0]["embedding"]


def get_embedding(text: str) -> list[float]:
    """生成 embedding 向量，使用全局确定的 provider。"""
    max_retries = 3
    for attempt in range(max_retries):
        try:
            if _embed_provider == "siliconflow":
                return _call_siliconflow(text)
            else:
                return _call_zhipuai(text)
        except Exception as e:
            if attempt < max_retries - 1:
                wait_s = 2 ** attempt
                print(f"    Embedding failed, retrying in {wait_s}s... ({e})")
                time.sleep(wait_s)
            else:
                raise


def _detect_provider() -> str:
    """启动时检测可用的 embedding provider。如果设置了 EMBED_PROVIDER 则优先使用。"""
    # 如果用户显式指定了 provider，优先尝试
    if EMBED_PROVIDER in ("siliconflow", "zhipuai"):
        if EMBED_PROVIDER == "siliconflow" and SILICONFLOW_API_KEY:
            try:
                _call_siliconflow("test")
                print("  Provider: SiliconFlow (netease-youdao/bce-embedding-base_v1) [explicit]")
                return "siliconflow"
            except Exception as e:
                print(f"  Explicit SiliconFlow failed: {e}, trying ZhipuAI...")

        if EMBED_PROVIDER == "zhipuai" and ZHIPUAI_API_KEY:
            try:
                _call_zhipuai("test")
                print("  Provider: ZhipuAI (embedding-3) [explicit]")
                return "zhipuai"
            except Exception as e:
                print(f"  Explicit ZhipuAI failed: {e}")
                if EMBED_PROVIDER == "zhipuai":
                    raise RuntimeError(f"Explicit provider ZhipuAI failed: {e}")

    # 自动检测
    if SILICONFLOW_API_KEY:
        try:
            _call_siliconflow("test")
            print("  Provider: SiliconFlow (netease-youdao/bce-embedding-base_v1) [auto]")
            return "siliconflow"
        except Exception:
            pass

    if ZHIPUAI_API_KEY:
        try:
            _call_zhipuai("test")
            print("  Provider: ZhipuAI (embedding-3) [auto]")
            return "zhipuai"
        except Exception:
            pass

    raise RuntimeError("No embedding provider available. Set SILICONFLOW_API_KEY or ZHIPUAI_API_KEY.")


# ─────────────────────────── 4. 写入 Chroma ────────────────────────

def make_id(node_name: str) -> str:
    """生成稳定的文档 ID。"""
    return hashlib.md5(node_name.encode("utf-8")).hexdigest()


def main():
    global _embed_provider

    print("=" * 60)
    print("  Knowledge Graph -> Chroma Vector Database Build")
    print("=" * 60)

    # Detect embedding provider
    print("\nDetecting embedding provider...")
    _embed_provider = _detect_provider()

    # Parse data
    print("\nParsing data files...")
    nodes = parse_nodes(NODES_FILE)
    relations = parse_relations(RELATIONS_FILE)
    print(f"  Nodes: {len(nodes)}")
    print(f"  Relations: {len(relations)}")

    # Index relations by node name
    rels_by_node: dict[str, list[dict]] = {}
    for rel in relations:
        rels_by_node.setdefault(rel["source"], []).append(rel)
        rels_by_node.setdefault(rel["target"], []).append(rel)

    # Initialize Chroma
    Path(CHROMA_PERSIST_DIR).mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)

    # Delete old collection and recreate
    collection_name = "knowledge_graph"
    try:
        client.delete_collection(collection_name)
        print(f"\nDeleted old collection: {collection_name}")
    except Exception:
        pass

    collection = client.create_collection(
        name=collection_name,
        metadata={"hnsw:space": "cosine"},
    )
    print(f"Created collection: {collection_name}")

    # Generate embeddings and write node by node
    print(f"\nGenerating embeddings for {len(nodes)} nodes...\n")

    ids, documents, metadatas, embeddings = [], [], [], []

    for idx, node in enumerate(nodes, 1):
        related = rels_by_node.get(node["name"], [])
        semantic_text = build_semantic_text(node, related)
        doc_id = make_id(node["name"])

        print(f"  [{idx}/{len(nodes)}] {node['type']}: {node['name']}")

        embedding = get_embedding(semantic_text)

        ids.append(doc_id)
        documents.append(semantic_text)
        metadatas.append({
            "name": node["name"],
            "type": node["type"],
            "relation_count": len(related),
        })
        embeddings.append(embedding)

        # Batch write every 10 items
        if len(ids) >= 10 or idx == len(nodes):
            collection.add(
                ids=ids,
                documents=documents,
                metadatas=metadatas,
                embeddings=embeddings,
            )
            print(f"    -> Batch wrote {len(ids)} records")
            ids, documents, metadatas, embeddings = [], [], [], []

            # Avoid rate limiting
            time.sleep(0.3)

    # Verify
    total = collection.count()
    print(f"\nDone! Chroma database: {total} vector records")
    print(f"Persist directory: {os.path.abspath(CHROMA_PERSIST_DIR)}")

    # Simple query test
    print("\nQuery test: searching for 'friction' related content...")
    query_embedding = get_embedding("摩擦力对汽车制动的影响")
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=3,
        include=["documents", "metadatas", "distances"],
    )
    for i, doc in enumerate(results["documents"][0]):
        meta = results["metadatas"][0][i]
        dist = results["distances"][0][i]
        print(f"  [{i+1}] {meta['type']}: {meta['name']} (distance: {dist:.4f})")
        preview = doc[:120].replace("\n", " ")
        print(f"      {preview}...")

    print("\n" + "=" * 60)


if __name__ == "__main__":
    main()
