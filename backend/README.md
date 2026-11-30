# Backend

## Docker Compose Files

- `docker-compose.dev.yml` is for local development only. It mounts the repository into `/app`, enables reload, and may start local Neo4j.
- `deploy/compose/docker-compose.prod.yml` is the only supported production compose file for 1Panel.
- `docker-compose.yml` is a guard file that fails loudly to prevent accidental production use.

Production operators should use:

```bash
docker compose --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml up -d backend
```

## 生成知识图谱查询数据

知识图谱查询数据需要先从 Neo4j 导出语义文件，再构建 Chroma 向量库。

### 1. 配置环境变量

确认 `.env` 中已配置：

```env
NEO4J_URI=bolt://localhost:7687
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=your_password
SILICONFLOW_API_KEY=your_api_key
```

可选配置：

```env
CHROMA_PERSIST_DIR=chroma_kg_db
SILICONFLOW_MODEL=Qwen/Qwen3-Embedding-4B
```

### 2. 导出 Neo4j 语义文件

```powershell
python tools/sync_neo4j_semantic_texts.py
```

生成文件：

```text
data/neo4j_nodes_semantic_texts.jsonl
data/neo4j_relationships_semantic_texts.jsonl
```

### 3. 构建 Chroma 向量库

```powershell
python tools/build_kg_chroma.py
```

默认写入目录：

```text
chroma_kg_db
```

如需同时索引节点记录，可使用：

```powershell
python tools/build_kg_chroma.py --include-node-records
```

### 4. 重启后端服务

重建 Chroma 后，重启后端服务：

```powershell
python main.py
```

### 5. 验证 Chroma 数据

```powershell
python -c "import chromadb, collections; c=chromadb.PersistentClient(path=r'chroma_kg_db').get_collection('knowledge_graph'); data=c.get(include=['metadatas'], limit=c.count()); print(c.count()); print(collections.Counter((m or {}).get('kind') for m in data.get('metadatas', [])))"
```

## 相关说明

详细的图数据库与向量数据库查询算法优化过程见项目`docx`目录：

```text
图数据库与向量数据库的查询算法优化.md
```
