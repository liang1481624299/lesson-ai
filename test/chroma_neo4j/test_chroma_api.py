"""
Chroma 数据库语义化查询接口测试
测试 http://127.0.0.1:8000 的 Chroma 相关 API
"""

import requests
import json

BASE_URL = "http://127.0.0.1:8000"


def print_section(title: str):
    """打印分隔标题"""
    print(f"\n{'='*60}")
    print(f"  {title}")
    print(f"{'='*60}")


def print_response(response: requests.Response, title: str = ""):
    """格式化打印响应"""
    if title:
        print(f"\n--- {title} ---")
    print(f"状态码: {response.status_code}")
    try:
        print(json.dumps(response.json(), ensure_ascii=False, indent=2))
    except:
        print(response.text)


# ==================== 测试 1: 健康检查 ====================
def test_health():
    """测试服务是否运行"""
    print_section("测试 1: 健康检查")
    response = requests.get(f"{BASE_URL}/health")
    print_response(response, "GET /health")
    return response.status_code == 200


# ==================== 测试 2: Chroma 连接测试 ====================
def test_chroma_connection():
    """测试 Chroma 数据库连接"""
    print_section("测试 2: Chroma 连接测试")
    response = requests.get(f"{BASE_URL}/api/chroma/test")
    print_response(response, "GET /api/chroma/test")
    return response.status_code == 200


# ==================== 测试 3: 获取所有集合 ====================
def test_list_collections():
    """获取所有 Chroma 集合"""
    print_section("测试 3: 获取所有集合")
    response = requests.get(f"{BASE_URL}/api/chroma/collections")
    print_response(response, "GET /api/chroma/collections")
    return response.status_code == 200


# ==================== 测试 4: 语义化查询 - knowledge_graph 集合 ====================
def test_query_knowledge_graph():
    """测试 knowledge_graph 集合的语义化查询"""
    print_section("测试 4: 语义化查询 knowledge_graph 集合")
    
    payload = {
        "collection_name": "knowledge_graph",
        "query_texts": ["汽车主题相关知识点"],
        "n_results": 3
    }
    
    response = requests.post(
        f"{BASE_URL}/api/chroma/query",
        json=payload,
        headers={"Content-Type": "application/json"}
    )
    print_response(response, "POST /api/chroma/query (knowledge_graph)")
    return response.status_code == 200


# ==================== 测试 5: 语义化查询 - cypher_queries 集合 ====================
def test_query_cypher():
    """测试 cypher_queries 集合的语义化查询"""
    print_section("测试 5: 语义化查询 cypher_queries 集合")
    
    payload = {
        "collection_name": "cypher_queries",
        "query_texts": ["学科覆盖关系查询"],
        "n_results": 5
    }
    
    response = requests.post(
        f"{BASE_URL}/api/chroma/query",
        json=payload,
        headers={"Content-Type": "application/json"}
    )
    print_response(response, "POST /api/chroma/query (cypher_queries)")
    return response.status_code == 200


# ==================== 测试 6: 多条语义查询 ====================
def test_multiple_queries():
    """测试多条语义化查询"""
    print_section("测试 6: 多条语义化查询")
    
    payload = {
        "collection_name": "knowledge_graph",
        "query_texts": [
            "摩擦力相关知识",
            "动量守恒定律",
            "汽车主题跨学科"
        ],
        "n_results": 2
    }
    
    response = requests.post(
        f"{BASE_URL}/api/chroma/query",
        json=payload,
        headers={"Content-Type": "application/json"}
    )
    print_response(response, "POST /api/chroma/query (多条查询)")
    return response.status_code == 200


# ==================== 测试 7: 知识图谱语义查询 (/api/kg/query) ====================
def test_kg_query():
    """测试知识图谱语义查询接口（完整流程）"""
    print_section("测试 7: 知识图谱语义查询 /api/kg/query")
    
    payload = {
        "queries": [
            "汽车主题覆盖哪些学科",
            "摩擦力属于哪个学科"
        ],
        "n_results": 3
    }
    
    response = requests.post(
        f"{BASE_URL}/api/kg/query",
        json=payload,
        headers={"Content-Type": "application/json"}
    )
    print_response(response, "POST /api/kg/query")
    return response.status_code == 200


# ==================== 测试 8: 知识图谱单条语义查询 ====================
def test_kg_query_single():
    """测试知识图谱单条语义查询接口"""
    print_section("测试 8: 知识图谱单条语义查询 /api/kg/query/single")
    
    # 该接口使用 query 参数而非 JSON body
    payload = {
        "query": "动量守恒涉及哪些学科",
        "n_results": 3
    }
    
    response = requests.post(
        f"{BASE_URL}/api/kg/query/single",
        params=payload,
        headers={"Content-Type": "application/json"}
    )
    print_response(response, "POST /api/kg/query/single")
    return response.status_code == 200


# ==================== 测试 9: 添加文档后查询 ====================
def test_add_and_query():
    """测试添加文档后进行语义查询"""
    print_section("测试 9: 添加文档后语义查询")
    
    # 先添加测试文档
    print("\n>>> 步骤 1: 添加测试文档")
    add_payload = {
        "collection_name": "test_collection",
        "documents": [
            "摩擦力是物体接触面之间阻碍相对运动的力",
            "动量守恒定律指出，在没有外力作用的系统中，总动量保持不变",
            "汽车设计涉及物理学、工程学、美学等多个学科领域"
        ],
        "metadatas": [
            {"type": "physics", "topic": "friction"},
            {"type": "physics", "topic": "momentum"},
            {"type": "cross_subject", "topic": "car_design"}
        ],
        "ids": ["test_1", "test_2", "test_3"]
    }
    
    add_response = requests.post(
        f"{BASE_URL}/api/chroma/add-documents",
        json=add_payload,
        headers={"Content-Type": "application/json"}
    )
    print_response(add_response, "POST /api/chroma/add-documents")
    
    if add_response.status_code == 200:
        # 然后进行语义查询
        print("\n>>> 步骤 2: 语义查询刚添加的文档")
        query_payload = {
            "collection_name": "test_collection",
            "query_texts": ["物理学中的守恒定律"],
            "n_results": 2
        }
        
        query_response = requests.post(
            f"{BASE_URL}/api/chroma/query",
            json=query_payload,
            headers={"Content-Type": "application/json"}
        )
        print_response(query_response, "POST /api/chroma/query (test_collection)")
        
        return query_response.status_code == 200
    
    return False


# ==================== 运行所有测试 ====================
def run_all_tests():
    """运行所有测试"""
    print("=" * 60)
    print("  Chroma 数据库语义化查询接口测试")
    print(f"  目标服务器: {BASE_URL}")
    print("=" * 60)
    
    tests = [
        ("健康检查", test_health),
        ("Chroma 连接", test_chroma_connection),
        ("获取集合列表", test_list_collections),
        ("knowledge_graph 语义查询", test_query_knowledge_graph),
        ("cypher_queries 语义查询", test_query_cypher),
        ("多条语义查询", test_multiple_queries),
        ("知识图谱语义查询", test_kg_query),
        ("知识图谱单条查询", test_kg_query_single),
        ("添加文档后查询", test_add_and_query),
    ]
    
    results = []
    for name, test_func in tests:
        try:
            success = test_func()
            results.append((name, success))
        except requests.exceptions.ConnectionError:
            print(f"\n错误: 无法连接到 {BASE_URL}")
            print("请确保 FastAPI 服务正在运行！")
            results.append((name, False))
        except Exception as e:
            print(f"\n异常: {str(e)}")
            results.append((name, False))
    
    # 打印测试汇总
    print_section("测试汇总")
    passed = sum(1 for _, success in results if success)
    total = len(results)
    
    for name, success in results:
        status = "通过" if success else "失败"
        symbol = "+" if success else "-"
        print(f"  [{symbol}] {name}: {status}")
    
    print(f"\n总计: {passed}/{total} 通过")
    print("=" * 60)
    
    return passed == total


if __name__ == "__main__":
    success = run_all_tests()
    exit(0 if success else 1)
