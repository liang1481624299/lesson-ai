from pathlib import Path
import sys

import chromadb
from dotenv import load_dotenv
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from lib.runtime_config import ensure_directory, get_chroma_resource_persist_dir

load_dotenv()

# 读取 Excel 文件
file_path = "teaching_designs.xlsx"
df = pd.read_excel(file_path)

# 初始化 ChromaDB (持久化存储)
persist_dir = get_chroma_resource_persist_dir()
ensure_directory(persist_dir)
client = chromadb.PersistentClient(path=persist_dir)
collection = client.get_or_create_collection(name="teaching_designs")

# 准备数据并导入
docs = []
metadatas = []
ids = []
embeddings = []

print(f"正在处理 {len(df)} 行数据...")

# 遍历每一行
for index, row in df.iterrows():
    # 获取前9列数据
    col_0 = str(row.iloc[0]) if pd.notna(row.iloc[0]) else ""
    col_1 = str(row.iloc[1]) if pd.notna(row.iloc[1]) else ""
    col_2 = str(row.iloc[2]) if pd.notna(row.iloc[2]) else ""
    col_3 = str(row.iloc[3]) if pd.notna(row.iloc[3]) else ""
    col_4 = str(row.iloc[4]) if pd.notna(row.iloc[4]) else ""
    col_5 = str(row.iloc[5]) if pd.notna(row.iloc[5]) else ""
    col_6 = str(row.iloc[6]) if pd.notna(row.iloc[6]) else ""
    col_7 = str(row.iloc[7]) if pd.notna(row.iloc[7]) else ""
    col_8 = str(row.iloc[8]) if pd.notna(row.iloc[8]) else ""

    # 构建搜索内容：包含全部9列，让向量搜索更准确
    search_content = f"{col_0} | {col_1} | {col_2} | {col_3} | {col_4} | {col_5} | {col_6} | {col_7} | {col_8}"

    docs.append(search_content)
    metadatas.append({
        "source_file": file_path,
        "row_index": index,
        "title_level_1": col_0,
        "title_level_2": col_1,
        "title_level_3": col_2,
        "url": col_3,
        "col_4": col_4,
        "col_5": col_5,
        "col_6": col_6,
        "col_7": col_7,
        "col_8": col_8
    })
    ids.append(f"row_{index}")
    # 运行时对 teaching_designs 使用 collection.get() 全量读取，不依赖向量检索。
    # 使用固定向量可避免首次导入时下载默认的 Chroma embedding 模型。
    embeddings.append([0.0] * 768)

# 批量存入 ChromaDB
if docs:
    collection.upsert(
        documents=docs,
        metadatas=metadatas,
        ids=ids,
        embeddings=embeddings,
    )
    print(f"✅ 成功将 {len(docs)} 行 Excel 数据存入 ChromaDB (集合: teaching_designs)！")
else:
    print("❌ Excel 文件为空")

# 验证导入结果
print(f"\n📊 集合中的文档数量: {collection.count()}")
