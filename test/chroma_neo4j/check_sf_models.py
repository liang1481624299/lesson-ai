"""检查 SiliconFlow embedding 模型的向量维度"""
import os, requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("SILICONFLOW_API_KEY", "")
URL = "https://api.siliconflow.cn/v1/embeddings"

# 测试几个常见模型
models = [
    "netease-youdao/bce-embedding-base_v1",
    "BAAI/bge-large-zh-v1.5",
    "BAAI/bge-m3",
    "Qwen/Qwen3-Embedding-0.6B",
]

for model in models:
    try:
        resp = requests.post(
            URL,
            json={"model": model, "input": "测试"},
            headers={"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"},
            timeout=15,
        )
        if resp.status_code == 200:
            data = resp.json()
            dim = len(data["data"][0]["embedding"])
            print(f"  OK: {model} -> {dim} dim")
        else:
            print(f"  ERR ({resp.status_code}): {model}")
    except Exception as e:
        print(f"  FAIL: {model} -> {e}")
