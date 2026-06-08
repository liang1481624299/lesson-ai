import os

os.environ['HF_ENDPOINT'] = 'https://hf-mirror.com'
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import chromadb
from dotenv import load_dotenv
import pandas as pd

from lib.runtime_config import ensure_directory, get_chroma_resource_persist_dir

load_dotenv()

# 1. 读取 Excel 文件
file_path = os.path.join(os.path.dirname(__file__), "..", "car_course.xlsx")
df = pd.read_excel(file_path)

# 显示数据情况
print(f"Excel 文件总行数: {len(df)}")
print("前几行数据:")
print(df.head())

# 2. 初始化 ChromaDB (持久化存储)
persist_dir = get_chroma_resource_persist_dir()
ensure_directory(persist_dir)
client = chromadb.PersistentClient(path=persist_dir)
collection = client.get_or_create_collection(name="car_course")

# 3. 准备数据并导入
docs = []
metadatas = []
ids = []

print(f"\n正在处理 {len(df)} 行数据...")

for index, row in df.iterrows():
    # 正确处理 Excel 格式：text 列作为内容，url 列作为元数据
    text = str(row.get("text", "")) if pd.notna(row.get("text", "")) else ""
    url = str(row.get("url", "")) if pd.notna(row.get("url", "")) else ""

    # 构建元数据
    metadata = {
        "source_file": file_path,
        "row_index": index,
        "url": url
    }

    docs.append(text)
    metadatas.append(metadata)
    ids.append(f"row_{index}")

# 4. 批量存入 ChromaDB
if docs:
    collection.add(
        documents=docs,
        metadatas=metadatas,
        ids=ids
    )
    print(f"✅ 成功将 {len(docs)} 行 Excel 数据存入 ChromaDB！")
else:
    print("❌ Excel 文件为空")
