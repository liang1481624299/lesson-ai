import os

# 设置 Hugging Face 镜像源
os.environ['HF_ENDPOINT'] = 'https://hf-mirror.com'
import chromadb
import pandas as pd
from dotenv import load_dotenv

import sys
sys.path.insert(0, os.path.dirname(__file__))
from lib.runtime_config import ensure_directory, get_chroma_resource_persist_dir

load_dotenv()

# 1. 读取 Excel 文件
file_path = "car_course.xlsx"  # 你的 Excel 文件路径
df = pd.read_excel(file_path)

# 2. 初始化 ChromaDB (持久化存储)
persist_dir = get_chroma_resource_persist_dir()
ensure_directory(persist_dir)
client = chromadb.PersistentClient(path=persist_dir)
collection = client.get_or_create_collection(name="car_course")

# 3. 准备数据并导入
# 我们遍历每一行，将行数据转换为文本
docs = []
metadatas = []
ids = []

print(f"正在处理 {len(df)} 行数据...")

for index, row in df.iterrows():
    title = str(row.iloc[0]).strip() if pd.notna(row.iloc[0]) else ""
    url = str(row.iloc[1]).strip() if len(row) > 1 and pd.notna(row.iloc[1]) else ""
    text_content = ", ".join(part for part in [title, url] if part)

    docs.append(text_content)
    metadatas.append({
        "source_file": file_path,
        "row_index": index,
        "title": title,
        "url": url,
    })
    ids.append(f"row_{index}")

# 4. 批量存入 ChromaDB
# Chroma 会自动处理向量化（使用默认的嵌入模型）
if docs:
    collection.upsert(
        documents=docs,
        metadatas=metadatas,
        ids=ids
    )
    print(f"✅ 成功将 {len(docs)} 行 Excel 数据存入 ChromaDB (集合: car_course)！")
else:
    print("❌ Excel 文件为空")
