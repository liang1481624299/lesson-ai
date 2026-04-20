"""
智谱API生成问题 -> 知识图谱查询 端到端测试

流程：
1. 使用内置prompt模板
2. 调用智谱API生成JSON格式的questions列表
3. 将questions传递给 /api/kg/query 接口
4. 输出返回的知识图谱数据（节点和关系已去重）
"""

import sys
import os
import json
import requests
from dotenv import load_dotenv
from zhipuai import ZhipuAI

# 加载环境变量
load_dotenv()

# Prompt 配置
PROMPT = """你是智识导航员，负责科研转化与知识解构。

主题："我是一位高中物理老师，想展开物理主题的备课讨论"

请基于以上备课主题，根据关键词排列组合，引申出以下2个固定格式问题和另外5个简短的相关问题：
xx主题在xx年级/学段涉及xx学科有哪些内容
xx年级/学段的xx主题培养学生什么核心素养和能力

简短问题要求：必须包含主题中的学段、年级和学科

请输出以下内容，格式为JSON：
{
  "questions": ["问题"]
}"""


KG_QUERY_URL = "http://127.0.0.1:8000/api/kg/query"


def read_prompt() -> str:
    """返回内置prompt内容。"""
    return PROMPT.strip()


def generate_questions(prompt: str) -> list[str]:
    """调用智谱API生成问题列表。"""
    print("=" * 60)
    print("  步骤 1: 调用智谱API生成问题列表")
    print("=" * 60)

    print(f"\n用户输入prompt:\n{prompt}\n")

    client = ZhipuAI(api_key=os.getenv("ZHIPUAI_API_KEY"))

    response = client.chat.completions.create(
        model="glm-4",
        messages=[
            {
                "role": "system",
                "content": "请严格按照用户要求的JSON格式输出，不要输出其他内容。",
            },
            {"role": "user", "content": prompt},
        ],
    )

    content = response.choices[0].message.content
    print(f"\n智谱API原始输出:\n{content}\n")

    # 解析JSON
    try:
        # 尝试直接解析
        data = json.loads(content)
        questions = data.get("questions", [])
    except json.JSONDecodeError:
        # 尝试提取JSON部分
        import re

        json_match = re.search(r"\{[\s\S]*\}", content)
        if json_match:
            data = json.loads(json_match.group())
            questions = data.get("questions", [])
        else:
            raise ValueError(f"无法从智谱API输出中解析JSON:\n{content}")

    print(f"提取到 {len(questions)} 个问题:")
    for i, q in enumerate(questions, 1):
        print(f"  {i}. {q}")

    return questions


def query_knowledge_graph(questions: list[str]) -> dict:
    """调用知识图谱查询接口。"""
    print("\n" + "=" * 60)
    print("  步骤 2: 调用知识图谱查询接口")
    print("=" * 60)

    payload = {"queries": questions, "n_results": 8}

    print(f"\n请求 URL: {KG_QUERY_URL}")
    print(f"请求参数: queries={len(questions)}条, n_results=8\n")

    max_retries = 3
    for attempt in range(max_retries):
        try:
            response = requests.post(KG_QUERY_URL, json=payload, timeout=60)
            response.raise_for_status()
            return response.json()
        except requests.exceptions.HTTPError as e:
            try:
                error_detail = response.json().get("detail", str(e))
            except:
                error_detail = str(e)
            print(f"请求失败 (尝试 {attempt+1}/{max_retries}): {error_detail}")
            if "Connection" in str(error_detail) and attempt < max_retries - 1:
                import time

                print("  2秒后重试...")
                time.sleep(2)
                continue
            raise


def print_results(results: dict):
    """格式化打印知识图谱查询结果。"""
    print("\n" + "=" * 60)
    print("  步骤 3: 知识图谱查询结果")
    print("=" * 60)

    nodes = results.get("nodes", [])
    links = results.get("links", [])

    # 打印节点
    print(f"\n  节点 ({len(nodes)}个，已去重):")
    for node in nodes:
        node_id = node.get("id", "")
        label = node.get("label", "")
        node_type = node.get("type", "")
        desc = node.get("desc", "")
        desc_preview = (desc[:40] + "...") if len(desc) > 40 else desc
        print(f"    [{node_type}] {label}")
        print(f"       id: {node_id}")
        if desc_preview:
            print(f"       {desc_preview}")

    # 打印关系
    print(f"\n  关系 ({len(links)}条，已去重):")
    for rel in links:
        rel_type = rel.get("type", "")
        source_id = rel.get("source", "")
        target_id = rel.get("target", "")
        decs = rel.get("decs", "") or ""
        decs_preview = (decs[:40] + "...") if len(decs) > 40 else decs

        # 根据 ID 查找节点名称
        source_name = next(
            (n.get("label", "") for n in nodes if n.get("id") == source_id), source_id
        )
        target_name = next(
            (n.get("label", "") for n in nodes if n.get("id") == target_id), target_id
        )

        print(f"    {source_name} -[{rel_type}]-> {target_name}")
        if decs_preview:
            print(f"           {decs_preview}")


def main():
    print("=" * 60)
    print("  智谱API -> 知识图谱查询 端到端测试")
    print("=" * 60)

    # 1. 读取prompt
    print("\n使用内置prompt模板")
    prompt = read_prompt()

    # 2. 调用智谱API生成问题
    questions = generate_questions(prompt)

    if not questions:
        print("\n错误: 智谱API未生成任何问题")
        return

    # 3. 调用知识图谱查询接口
    results = query_knowledge_graph(questions)

    # 4. 打印结果
    print_results(results)

    # 5. 保存JSON结果
    output_file = os.path.join(os.path.dirname(__file__), "kg_query_result.json")
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print(f"\n结果已保存到: {output_file}")


if __name__ == "__main__":
    main()
