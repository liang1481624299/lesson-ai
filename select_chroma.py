import chromadb
from dotenv import load_dotenv

from runtime_config import get_chroma_persist_dir

load_dotenv()

# 1. 连接客户端 (路径要和导入时保持一致)
client = chromadb.PersistentClient(path=get_chroma_persist_dir())

# 2. 获取集合
collection = client.get_collection("excel_data")

# 3. 查看总共有多少条数据
count = collection.count()
print(f"📊 数据库中共有 {count} 条数据")

# 4. 获取前 5 条数据预览 (避免数据太多刷屏)
# include=['documents', 'metadatas'] 表示同时返回文本内容和元数据
results = collection.get(limit=5, include=['documents', 'metadatas'])

print("\n--- 数据预览 ---")
for i, doc in enumerate(results['documents']):
    print(f"ID: {results['ids'][i]}")
    print(f"内容: {doc}")
    print(f"元数据: {results['metadatas'][i]}")
    print("-" * 30)
