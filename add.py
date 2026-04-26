# add.py
import os
os.environ['HF_ENDPOINT'] = 'https://hf-mirror.com'
import chromadb
import pandas as pd
from dotenv import load_dotenv
from lib.runtime_config import ensure_directory, get_chroma_resource_persist_dir

load_dotenv()

# 1. 读取 Excel 文件
file_path = "car_course.xlsx"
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
    # 只使用第一列作为标题，第二列作为 URL
    title = str(row.iloc[0]) if pd.notna(row.iloc[0]) else ""
    url = str(row.iloc[1]) if pd.notna(row.iloc[1]) else ""
    
    # 构建文档内容
    text_content = f"{title}, {url}"
    
    # 构建元数据
    metadata = {
        "source_file": file_path,
        "row_index": index,
        "title": title,
        "url": url
    }

    docs.append(text_content)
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