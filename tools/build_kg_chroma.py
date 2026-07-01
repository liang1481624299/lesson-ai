import argparse
import json
import os
from pathlib import Path
import time
from typing import Any

import chromadb
from dotenv import load_dotenv
import requests

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = BASE_DIR
BACKEND_ENV = BACKEND_DIR / ".env"
DEFAULT_NODES_FILE = BACKEND_DIR / "data" / "neo4j_nodes_semantic_texts.jsonl"
DEFAULT_RELATIONSHIPS_FILE = BACKEND_DIR / "data" / "neo4j_relationships_semantic_texts.jsonl"
DEFAULT_CHROMA_DIR = BACKEND_DIR / "chroma_kg_db"
COLLECTION_NAME = "knowledge_graph"

SILICONFLOW_EMBED_URL = "https://api.siliconflow.cn/v1/embeddings"
DEFAULT_SILICONFLOW_MODEL = "Qwen/Qwen3-Embedding-4B"

ZHIPUAI_EMBED_URL = "https://open.bigmodel.cn/api/paas/v4/embeddings"
DEFAULT_ZHIPUAI_MODEL = "embedding-3"


def resolve_chroma_dir() -> Path:
    raw_dir = os.getenv("CHROMA_PERSIST_DIR")
    if not raw_dir:
        return DEFAULT_CHROMA_DIR
    path = Path(raw_dir)
    if not path.is_absolute():
        path = BACKEND_DIR / path
    return path


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    records = []
    with path.open("r", encoding="utf-8") as file:
        for line in file:
            line = line.strip()
            if line:
                records.append(json.loads(line))
    return records


def ensure_unique_record_ids(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: dict[str, int] = {}
    unique_records = []
    for record in records:
        base_id = record["id"]
        count = seen.get(base_id, 0) + 1
        seen[base_id] = count
        if count == 1:
            unique_records.append(record)
            continue

        copied = dict(record)
        copied["metadata"] = dict(record.get("metadata", {}))
        copied["metadata"]["original_record_id"] = base_id
        copied["id"] = f"{base_id}#{count}"
        unique_records.append(copied)

    duplicate_count = sum(count - 1 for count in seen.values() if count > 1)
    if duplicate_count:
        print(f"Deduplicated Chroma ids: {duplicate_count}", flush=True)
    return unique_records


def chroma_metadata(metadata: dict[str, Any]) -> dict[str, str | int | float | bool]:
    cleaned: dict[str, str | int | float | bool] = {}
    for key, value in metadata.items():
        if value is None:
            continue
        if isinstance(value, str | int | float | bool):
            cleaned[key] = value
        else:
            cleaned[key] = json.dumps(value, ensure_ascii=False)
    return cleaned


def get_embeddings_siliconflow(texts: list[str], api_key: str, model: str) -> list[list[float]]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {"model": model, "input": texts}

    for attempt in range(3):
        try:
            response = requests.post(
                SILICONFLOW_EMBED_URL,
                json=payload,
                headers=headers,
                timeout=60,
            )
            response.raise_for_status()
            data = response.json()["data"]
            return [item["embedding"] for item in sorted(data, key=lambda item: item["index"])]
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2**attempt)

    raise RuntimeError("SiliconFlow embedding request failed")


def get_embeddings_zhipuai(texts: list[str], api_key: str, model: str) -> list[list[float]]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {"model": model, "input": texts}

    for attempt in range(3):
        try:
            response = requests.post(
                ZHIPUAI_EMBED_URL,
                json=payload,
                headers=headers,
                timeout=60,
            )
            response.raise_for_status()
            data = response.json()["data"]
            return [item["embedding"] for item in sorted(data, key=lambda item: item["index"])]
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2**attempt)

    raise RuntimeError("ZhipuAI embedding request failed")


def get_embeddings(
    texts: list[str], api_key: str, model: str, provider: str = "siliconflow"
) -> list[list[float]]:
    if provider == "zhipuai":
        return get_embeddings_zhipuai(texts, api_key, model)
    return get_embeddings_siliconflow(texts, api_key, model)


def write_records_to_chroma(
    records: list[dict[str, Any]],
    chroma_dir: Path,
    api_key: str,
    model: str,
    batch_size: int,
    resume: bool,
    provider: str = "siliconflow",
) -> int:
    chroma_dir.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(chroma_dir))

    if resume:
        collection = client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"description": "Neo4j knowledge graph node and relationship semantic index"},
        )
        existing = collection.get(include=[])
        existing_ids = set(existing.get("ids", []))
        records = [record for record in records if record["id"] not in existing_ids]
        print(f"Resume mode: skipped {len(existing_ids)} existing records", flush=True)
    else:
        try:
            client.delete_collection(COLLECTION_NAME)
        except Exception:
            pass
        collection = client.create_collection(
            name=COLLECTION_NAME,
            metadata={"description": "Neo4j knowledge graph node and relationship semantic index"},
        )

    total = 0
    for start in range(0, len(records), batch_size):
        batch = records[start : start + batch_size]
        ids = [record["id"] for record in batch]
        documents = [record["text"] for record in batch]
        metadatas = [chroma_metadata(record["metadata"]) for record in batch]
        embeddings = get_embeddings(documents, api_key, model, provider=provider)

        collection.add(
            ids=ids,
            documents=documents,
            metadatas=metadatas,
            embeddings=embeddings,
        )
        total += len(batch)
        print(f"Wrote {total}/{len(records)} records", flush=True)
        time.sleep(0.2)

    return collection.count()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="将 Neo4j 节点/关系语义文本 embedding 后写入 Chroma。"
    )
    parser.add_argument("--nodes-file", default=str(DEFAULT_NODES_FILE))
    parser.add_argument(
        "--relationships-file",
        default=str(DEFAULT_RELATIONSHIPS_FILE),
        help="关系语义 JSONL 文件，默认读取 data/neo4j_relationships_semantic_texts.jsonl",
    )
    parser.add_argument("--chroma-dir", help="Chroma 持久化目录，默认读取 CHROMA_PERSIST_DIR")
    parser.add_argument("--api-key", help="SiliconFlow API key，默认读取 SILICONFLOW_API_KEY")
    parser.add_argument(
        "--model", default=os.getenv("SILICONFLOW_MODEL", DEFAULT_SILICONFLOW_MODEL)
    )
    parser.add_argument(
        "--embed-provider",
        choices=["siliconflow", "zhipuai"],
        default="siliconflow",
        help="Embedding 提供商（默认 siliconflow）",
    )
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--resume", action="store_true", help="跳过 Chroma 中已存在的记录")
    parser.add_argument(
        "--include-node-records",
        action="store_true",
        help="同时索引独立节点记录。默认只索引关系记录，以适配查询逻辑返回完整子图。",
    )
    return parser.parse_args()


def main() -> None:
    load_dotenv(BACKEND_ENV, override=False)
    load_dotenv(BASE_DIR / ".env", override=False)
    args = parse_args()

    api_key = args.api_key
    provider = args.embed_provider
    model = args.model
    if not api_key:
        if provider == "zhipuai":
            api_key = os.getenv("ZHIPUAI_API_KEY")
            if not model or model == DEFAULT_SILICONFLOW_MODEL:
                model = os.getenv("ZHIPUAI_EMBED_MODEL", DEFAULT_ZHIPUAI_MODEL)
        else:
            api_key = os.getenv("SILICONFLOW_API_KEY")
    if not api_key:
        raise ValueError(f"缺少 {provider.upper()}_API_KEY")

    chroma_dir = Path(args.chroma_dir).resolve() if args.chroma_dir else resolve_chroma_dir()
    node_records = load_jsonl(Path(args.nodes_file))
    relationship_records = load_jsonl(Path(args.relationships_file))
    records = (
        node_records + relationship_records if args.include_node_records else relationship_records
    )
    records = ensure_unique_record_ids(records)
    if not records:
        raise ValueError("没有可写入 Chroma 的语义记录")

    print(f"Node records: {len(node_records)}")
    print(f"Relationship records: {len(relationship_records)}")
    print(
        f"Indexed node records: {sum(1 for record in records if record.get('metadata', {}).get('kind') == 'node')}"
    )
    print(
        f"Indexed relationship records: {sum(1 for record in records if record.get('metadata', {}).get('kind') == 'relationship')}"
    )
    print(f"Records: {len(records)}")
    print(f"Chroma dir: {chroma_dir}")
    print(f"Collection: {COLLECTION_NAME}")
    print(f"Embedding provider: {provider}")
    print(f"Embedding model: {model}")

    count = write_records_to_chroma(
        records=records,
        chroma_dir=chroma_dir,
        api_key=api_key,
        model=model,
        batch_size=args.batch_size,
        resume=args.resume,
        provider=provider,
    )
    print(f"Done. Chroma {COLLECTION_NAME}: {count} records")


if __name__ == "__main__":
    main()
