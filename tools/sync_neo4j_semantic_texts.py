import argparse
import json
import os
from pathlib import Path
import re
from typing import Any

from dotenv import load_dotenv
from neo4j import GraphDatabase

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_ENV = BASE_DIR / ".env"
DEFAULT_NODES_OUTPUT = BASE_DIR / "data" / "neo4j_nodes_semantic_texts.jsonl"
DEFAULT_RELATIONSHIPS_OUTPUT = (
    BASE_DIR / "data" / "neo4j_relationships_semantic_texts.jsonl"
)
DEFAULT_CYPHER_FILE = BASE_DIR / "car.cypher"


def load_config(args: argparse.Namespace) -> tuple[str, str, str]:
    load_dotenv(BACKEND_ENV, override=False)

    uri = args.uri or os.getenv("NEO4J_URI")
    username = args.username or os.getenv("NEO4J_USERNAME")
    password = args.password or os.getenv("NEO4J_PASSWORD")

    missing = [
        name
        for name, value in (
            ("NEO4J_URI", uri),
            ("NEO4J_USERNAME", username),
            ("NEO4J_PASSWORD", password),
        )
        if not value
    ]
    if missing:
        raise ValueError(f"Neo4j 配置缺失: {', '.join(missing)}")

    return uri, username, password


def clean_text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def parse_cypher_value(raw: str) -> str | int | float:
    raw = raw.strip()
    if raw.startswith('"') and raw.endswith('"'):
        return raw[1:-1].replace('\\"', '"')
    try:
        if "." in raw:
            return float(raw)
        return int(raw)
    except ValueError:
        return raw


def parse_cypher_properties(raw: str) -> dict[str, Any]:
    props: dict[str, Any] = {}
    for match in re.finditer(r"(\w+)\s*:\s*(\"(?:\\.|[^\"])*\"|-?\d+(?:\.\d+)?)", raw):
        props[match.group(1)] = parse_cypher_value(match.group(2))
    return props


def parse_cypher_graph(
    cypher_file: Path,
) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    nodes_by_var: dict[str, dict[str, Any]] = {}
    relationships_by_id: dict[str, dict[str, Any]] = {}
    relationships_without_id_by_type: dict[str, list[dict[str, Any]]] = {}

    if not cypher_file.exists():
        return nodes_by_var, {
            "by_id": relationships_by_id,
            "without_id_by_type": relationships_without_id_by_type,
        }

    node_pattern = re.compile(r"^CREATE\s*\((\w+):Node\s*\{(.*)\}\)\s*$")
    rel_pattern = re.compile(
        r"^CREATE\s*\((\w+)\)-\[:([^\s\{\]]+)\s*(?:\{(.*)\})?\]->\((\w+)\)\s*$"
    )

    with cypher_file.open("r", encoding="utf-8") as file:
        for raw_line in file:
            line = raw_line.strip()
            node_match = node_pattern.match(line)
            if node_match:
                var_name = node_match.group(1)
                props = parse_cypher_properties(node_match.group(2))
                node_type = clean_text(props.get("type"))
                nodes_by_var[var_name] = {
                    "element_id": clean_text(props.get("id")) or var_name,
                    "labels": [label for label in ("Node", node_type) if label],
                    "properties": props,
                }
                continue

            rel_match = rel_pattern.match(line)
            if rel_match:
                source_var = rel_match.group(1)
                relation_type = rel_match.group(2)
                props = parse_cypher_properties(rel_match.group(3) or "")
                target_var = rel_match.group(4)
                source = nodes_by_var.get(source_var)
                target = nodes_by_var.get(target_var)
                if not source or not target:
                    continue

                relationship = {
                    "type": relation_type,
                    "properties": props,
                    "source": source,
                    "target": target,
                }
                rel_id = clean_text(props.get("id"))
                if rel_id:
                    relationships_by_id[rel_id] = relationship
                else:
                    relationships_without_id_by_type.setdefault(
                        relation_type, []
                    ).append(relationship)

    return nodes_by_var, {
        "by_id": relationships_by_id,
        "without_id_by_type": relationships_without_id_by_type,
    }


def is_short_description(text: str) -> bool:
    return len(text.strip()) < 12


def get_node_name(properties: dict[str, Any], element_id: str = "") -> str:
    name = clean_text(
        properties.get("label")
        or properties.get("name")
        or properties.get("title")
        or properties.get("id")
    )
    if name:
        return name
    if element_id:
        return f"未命名节点({element_id})"
    return "未命名节点"


def has_named_node_properties(properties: dict[str, Any]) -> bool:
    return bool(
        clean_text(
            properties.get("label")
            or properties.get("name")
            or properties.get("title")
            or properties.get("id")
        )
    )


def get_node_type(labels: list[str], properties: dict[str, Any]) -> str:
    return clean_text(properties.get("type") or (labels[0] if labels else "未分类节点"))


def build_node_description(name: str, node_type: str, raw_description: str) -> str:
    if raw_description and not is_short_description(raw_description):
        return raw_description
    if raw_description:
        return f"{name}是知识图谱中的{node_type}节点，原始说明为：{raw_description}。"
    return f"{name}是知识图谱中的{node_type}节点，可用于围绕该概念、课程内容或教学要素进行语义检索。"


def build_node_document(node: dict[str, Any]) -> str:
    props = node["properties"]
    name = get_node_name(props, node["element_id"])
    node_type = get_node_type(node["labels"], props)
    description = build_node_description(
        name,
        node_type,
        clean_text(props.get("description") or props.get("desc")),
    )

    parts = [
        f"节点名称：{name}",
        f"节点类型：{node_type}",
        f"节点描述：{description}",
    ]

    level = clean_text(props.get("level"))
    importance = clean_text(props.get("importance"))
    if level:
        parts.append(f"层级：{level}")
    if importance:
        parts.append(f"重要性：{importance}")

    return "\n".join(parts)


def build_relationship_description(
    source_name: str,
    target_name: str,
    relation_label: str,
    relation_type: str,
    raw_description: str,
) -> str:
    relation_name = relation_label or relation_type
    if raw_description and not is_short_description(raw_description):
        return raw_description
    if raw_description and raw_description != relation_name:
        return f"{source_name}与{target_name}之间存在{relation_name}关系，原始说明为：{raw_description}。"
    return f"{source_name}通过{relation_name}关系连接到{target_name}，表示二者在知识图谱中的课程、概念或教学关联。"


def build_relationship_document(rel: dict[str, Any]) -> str:
    props = rel["properties"]
    source = rel["source"]
    target = rel["target"]
    source_name = get_node_name(source["properties"], source["element_id"])
    target_name = get_node_name(target["properties"], target["element_id"])
    source_type = get_node_type(source["labels"], source["properties"])
    target_type = get_node_type(target["labels"], target["properties"])
    source_description = build_node_description(
        source_name,
        source_type,
        clean_text(source["properties"].get("description") or source["properties"].get("desc")),
    )
    target_description = build_node_description(
        target_name,
        target_type,
        clean_text(target["properties"].get("description") or target["properties"].get("desc")),
    )
    relation_type = clean_text(rel["type"])
    relation_label = clean_text(props.get("label")) or relation_type
    description = build_relationship_description(
        source_name,
        target_name,
        relation_label,
        relation_type,
        clean_text(props.get("description") or props.get("desc")),
    )

    parts = [
        f"关系名称：{source_name} {relation_label} {target_name}",
        f"源节点：{source_name}",
        f"源节点类型：{source_type}",
        f"源节点描述：{source_description}",
        f"目标节点：{target_name}",
        f"目标节点类型：{target_type}",
        f"目标节点描述：{target_description}",
        f"关系类型：{relation_type}",
        f"关系描述：{description}",
    ]

    strength = clean_text(props.get("strength"))
    rel_kind = clean_text(props.get("type"))
    if rel_kind and rel_kind != relation_type:
        parts.append(f"关系分类：{rel_kind}")
    if strength:
        parts.append(f"关系强度：{strength}")

    return "\n".join(parts)


def fetch_nodes(driver) -> list[dict[str, Any]]:
    query = """
    MATCH (n)
    RETURN
      elementId(n) AS element_id,
      labels(n) AS labels,
      properties(n) AS properties
    ORDER BY coalesce(n.id, n.label, n.name, elementId(n))
    """
    with driver.session() as session:
        return [dict(record) for record in session.run(query)]


def fetch_relationships(driver) -> list[dict[str, Any]]:
    query = """
    MATCH (s)-[r]->(t)
    RETURN
      elementId(r) AS element_id,
      type(r) AS type,
      properties(r) AS properties,
      elementId(s) AS source_element_id,
      elementId(t) AS target_element_id,
      labels(s) AS source_labels,
      labels(t) AS target_labels,
      properties(s) AS source_properties,
      properties(t) AS target_properties
    ORDER BY coalesce(r.id, elementId(r))
    """
    relationships = []
    with driver.session() as session:
        for record in session.run(query):
            data = dict(record)
            relationships.append(
                {
                    "element_id": data["element_id"],
                    "type": data["type"],
                    "properties": data["properties"],
                    "source": {
                        "element_id": data["source_element_id"],
                        "labels": data["source_labels"],
                        "properties": data["source_properties"],
                    },
                    "target": {
                        "element_id": data["target_element_id"],
                        "labels": data["target_labels"],
                        "properties": data["target_properties"],
                    },
                }
            )
    return relationships


def enrich_relationships_from_cypher(
    relationships: list[dict[str, Any]], cypher_relationships: dict[str, Any]
) -> tuple[list[dict[str, Any]], int]:
    by_id = cypher_relationships["by_id"]
    without_id_by_type = {
        rel_type: list(items)
        for rel_type, items in cypher_relationships["without_id_by_type"].items()
    }
    enriched: list[dict[str, Any]] = []
    matched_count = 0

    for rel in relationships:
        props = rel["properties"]
        rel_id = clean_text(props.get("id"))
        cypher_rel = by_id.get(rel_id) if rel_id else None
        if not cypher_rel:
            queue = without_id_by_type.get(clean_text(rel["type"]), [])
            cypher_rel = queue.pop(0) if queue else None

        if cypher_rel:
            merged_rel = dict(rel)
            merged_rel["type"] = cypher_rel["type"]
            merged_rel["properties"] = {**cypher_rel["properties"], **props}
            merged_rel["source"] = cypher_rel["source"]
            merged_rel["target"] = cypher_rel["target"]
            enriched.append(merged_rel)
            matched_count += 1
        else:
            enriched.append(rel)

    return enriched, matched_count


def node_record(node: dict[str, Any]) -> dict[str, Any]:
    props = node["properties"]
    name = get_node_name(props, node["element_id"])
    node_type = get_node_type(node["labels"], props)
    description = build_node_description(
        name,
        node_type,
        clean_text(props.get("description") or props.get("desc")),
    )
    source_id = clean_text(props.get("id")) or node["element_id"]

    return {
        "id": f"node:{source_id}",
        "kind": "node",
        "text": build_node_document(node),
        "metadata": {
            "kind": "node",
            "neo4j_element_id": node["element_id"],
            "source_id": source_id,
            "label": name,
            "type": node_type,
            "description": description,
            "labels": node["labels"],
        },
    }


def relationship_record(rel: dict[str, Any]) -> dict[str, Any]:
    props = rel["properties"]
    source_props = rel["source"]["properties"]
    target_props = rel["target"]["properties"]
    source_name = get_node_name(source_props, rel["source"]["element_id"])
    target_name = get_node_name(target_props, rel["target"]["element_id"])
    relation_type = clean_text(rel["type"])
    relation_label = clean_text(props.get("label")) or relation_type
    description = build_relationship_description(
        source_name,
        target_name,
        relation_label,
        relation_type,
        clean_text(props.get("description") or props.get("desc")),
    )
    rel_id = clean_text(props.get("id")) or rel["element_id"]

    return {
        "id": f"relationship:{rel_id}",
        "kind": "relationship",
        "text": build_relationship_document(rel),
        "metadata": {
            "kind": "relationship",
            "neo4j_element_id": rel["element_id"],
            "source_element_id": rel["source"]["element_id"],
            "target_element_id": rel["target"]["element_id"],
            "source_id": clean_text(source_props.get("id"))
            or rel["source"]["element_id"],
            "target_id": clean_text(target_props.get("id"))
            or rel["target"]["element_id"],
            "source_label": source_name,
            "source_type": get_node_type(rel["source"]["labels"], source_props),
            "target_label": target_name,
            "target_type": get_node_type(rel["target"]["labels"], target_props),
            "relation_type": relation_type,
            "relation_label": relation_label,
            "description": description,
        },
    }


def write_jsonl(records: list[dict[str, Any]], output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf-8") as file:
        for record in records:
            file.write(json.dumps(record, ensure_ascii=False) + "\n")


def build_stats(
    nodes: list[dict[str, Any]], relationships: list[dict[str, Any]]
) -> dict[str, int]:
    named_nodes = sum(
        1 for node in nodes if get_node_name(node["properties"]) != "未命名节点"
    )
    described_nodes = sum(
        1
        for node in nodes
        if clean_text(
            node["properties"].get("description") or node["properties"].get("desc")
        )
    )
    relationships_with_named_endpoints = sum(
        1
        for rel in relationships
        if get_node_name(rel["source"]["properties"]) != "未命名节点"
        and get_node_name(rel["target"]["properties"]) != "未命名节点"
    )
    described_relationships = sum(
        1
        for rel in relationships
        if clean_text(
            rel["properties"].get("description") or rel["properties"].get("desc")
        )
    )
    return {
        "named_nodes": named_nodes,
        "unnamed_nodes": len(nodes) - named_nodes,
        "described_nodes": described_nodes,
        "relationships_with_named_endpoints": relationships_with_named_endpoints,
        "relationships_with_unnamed_endpoint": len(relationships)
        - relationships_with_named_endpoints,
        "described_relationships": described_relationships,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="从 Neo4j 抽取所有节点和关系，并构造用于向量库的语义文本。"
    )
    parser.add_argument("--uri", help="Neo4j URI，例如 bolt://host:7687")
    parser.add_argument("--username", help="Neo4j 用户名")
    parser.add_argument("--password", help="Neo4j 密码")
    parser.add_argument(
        "--nodes-output",
        default=str(DEFAULT_NODES_OUTPUT),
        help=f"节点 JSONL 输出路径，默认 {DEFAULT_NODES_OUTPUT}",
    )
    parser.add_argument(
        "--relationships-output",
        default=str(DEFAULT_RELATIONSHIPS_OUTPUT),
        help=f"关系 JSONL 输出路径，默认 {DEFAULT_RELATIONSHIPS_OUTPUT}",
    )
    parser.add_argument(
        "--cypher-file",
        default=str(DEFAULT_CYPHER_FILE),
        help=f"用于修复关系端点的 Cypher 文件，默认 {DEFAULT_CYPHER_FILE}",
    )
    parser.add_argument(
        "--sample",
        type=int,
        default=3,
        help="打印前 N 条样例，默认 3；设为 0 则不打印。",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    uri, username, password = load_config(args)
    nodes_output = Path(args.nodes_output).resolve()
    relationships_output = Path(args.relationships_output).resolve()
    cypher_file = Path(args.cypher_file).resolve()

    driver = GraphDatabase.driver(uri, auth=(username, password))
    try:
        driver.verify_connectivity()
        nodes = fetch_nodes(driver)
        relationships = fetch_relationships(driver)
    finally:
        driver.close()

    named_nodes = [
        node for node in nodes if has_named_node_properties(node["properties"])
    ]
    _, cypher_relationships = parse_cypher_graph(cypher_file)
    relationships, fixed_relationship_count = enrich_relationships_from_cypher(
        relationships, cypher_relationships
    )
    node_records = [node_record(node) for node in named_nodes]
    relationship_records = [relationship_record(rel) for rel in relationships]
    write_jsonl(node_records, nodes_output)
    write_jsonl(relationship_records, relationships_output)
    stats = build_stats(nodes, relationships)

    print(f"Neo4j nodes: {len(nodes)}")
    print(f"Neo4j relationships: {len(relationships)}")
    print(f"Exported node semantic records: {len(node_records)}")
    print(f"Exported relationship semantic records: {len(relationship_records)}")
    print(f"Relationships fixed from Cypher endpoints: {fixed_relationship_count}")
    print(f"Named nodes: {stats['named_nodes']}")
    print(f"Unnamed nodes: {stats['unnamed_nodes']}")
    print(f"Nodes with original description: {stats['described_nodes']}")
    print(
        "Relationships with named endpoints: "
        f"{stats['relationships_with_named_endpoints']}"
    )
    print(
        "Relationships with unnamed endpoint: "
        f"{stats['relationships_with_unnamed_endpoint']}"
    )
    print(
        "Relationships with original description: "
        f"{stats['described_relationships']}"
    )
    print(f"Nodes output: {nodes_output}")
    print(f"Relationships output: {relationships_output}")

    if args.sample > 0:
        print("\nNode samples:")
        for record in node_records[: args.sample]:
            print(json.dumps(record, ensure_ascii=False, indent=2))
        print("\nRelationship samples:")
        for record in relationship_records[: args.sample]:
            print(json.dumps(record, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
