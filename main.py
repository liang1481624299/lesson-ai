"""
FastAPI 后端服务 - 智谱清言流式接口
"""
import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from zhipuai import ZhipuAI
from neo4j import GraphDatabase
import chromadb

# 加载环境变量
load_dotenv()

app = FastAPI(title="智谱清言 API 服务", version="1.0.0")


def get_api_key() -> str:
    """获取 API Key"""
    api_key = os.getenv("ZHIPUAI_API_KEY")
    if not api_key:
        raise ValueError("未配置 ZHIPUAI_API_KEY 环境变量")
    return api_key


# Neo4j 数据库连接
class Neo4jConnection:
    """Neo4j 数据库连接管理"""
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(Neo4jConnection, cls).__new__(cls)
            cls._instance._initialize()
        return cls._instance
    
    def _initialize(self):
        """初始化数据库连接"""
        uri = os.getenv("NEO4J_URI")
        username = os.getenv("NEO4J_USERNAME")
        password = os.getenv("NEO4J_PASSWORD")
        
        if not all([uri, username, password]):
            raise ValueError("未配置 Neo4j 数据库连接信息")
        
        try:
            self.driver = GraphDatabase.driver(uri, auth=(username, password))
            # 测试连接
            self.driver.verify_connectivity()
            print("Neo4j 数据库连接成功")
        except Exception as e:
            raise ValueError(f"Neo4j 数据库连接失败: {str(e)}")
    
    def close(self):
        """关闭数据库连接"""
        if hasattr(self, 'driver'):
            self.driver.close()


# 创建 Neo4j 连接实例
neo4j_conn = Neo4jConnection()


# Chroma 数据库连接
class ChromaConnection:
    """Chroma 数据库连接管理"""
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(ChromaConnection, cls).__new__(cls)
            cls._instance._initialize()
        return cls._instance
    
    def _initialize(self):
        """初始化 Chroma 客户端"""
        try:
            # 创建 Chroma 客户端（使用内存存储）
            print("正在初始化 Chroma 客户端...")
            # 导入必要的模块
            from chromadb.config import Settings
            from chromadb.utils import embedding_functions
            
            # 创建一个简单的嵌入函数，避免下载模型
            class SimpleEmbeddingFunction:
                def __call__(self, texts):
                    # 简单的嵌入函数，返回固定长度的向量
                    return [[0.0 for _ in range(768)] for _ in texts]
            
            # 创建设置
            settings = Settings(
                anonymized_telemetry=False,
                is_persistent=False
            )
            
            # 创建客户端
            self.client = chromadb.Client(settings=settings)
            print("Chroma 数据库连接成功")
        except Exception as e:
            print(f"Chroma 数据库连接失败: {str(e)}")
            # 即使连接失败，也不阻止服务启动
            self.client = None
    
    def get_or_create_collection(self, collection_name):
        """获取或创建集合"""
        if not self.client:
            raise ValueError("Chroma 客户端未初始化")
        
        try:
            print(f"正在获取或创建集合: {collection_name}")
            # 使用默认配置创建集合
            collection = self.client.get_or_create_collection(name=collection_name)
            print(f"集合 {collection_name} 创建/获取成功")
            return collection
        except Exception as e:
            print(f"创建/获取集合失败: {str(e)}")
            raise


# 创建 Chroma 连接实例
chroma_conn = ChromaConnection()


class ChatRequest(BaseModel):
    """聊天请求模型"""
    message: str
    model: str = "glm-4"
    stream: bool = True


def generate_stream(message: str, model: str = "glm-4"):
    """生成流式响应"""
    try:
        api_key = get_api_key()
        client = ZhipuAI(api_key=api_key)
        
        response = client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": message}],
            stream=True,
        )
        
        for chunk in response:
            if chunk.choices[0].delta.content:
                content = chunk.choices[0].delta.content
                yield f"data: {content}\n\n"
        
        yield "data: [DONE]\n\n"
        
    except Exception as e:
        yield f"data: [ERROR] {str(e)}\n\n"


@app.get("/")
async def root():
    """根路径"""
    return {"message": "智谱清言 API 服务运行中", "docs": "/docs"}


@app.post("/api/chat")
async def chat(request: ChatRequest):
    """
    聊天接口（流式）
    
    返回 Server-Sent Events (SSE) 格式的流式数据
    """
    if not request.stream:
        # 同步模式
        try:
            api_key = get_api_key()
            client = ZhipuAI(api_key=api_key)
            
            response = client.chat.completions.create(
                model=request.model,
                messages=[{"role": "user", "content": request.message}],
                stream=False,
            )
            
            return {"content": response.choices[0].message.content}
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
    
    # 流式模式
    return StreamingResponse(
        generate_stream(request.message, request.model),
        media_type="text/event-stream"
    )


@app.get("/health")
async def health_check():
    """健康检查"""
    return {"status": "healthy"}


# Neo4j 数据库操作接口
class CreateNodeRequest(BaseModel):
    """创建节点请求模型"""
    label: str
    properties: dict


@app.post("/api/neo4j/create-node")
async def create_node(request: CreateNodeRequest):
    """
    创建 Neo4j 节点
    
    Args:
        request: 创建节点请求
    """
    try:
        with neo4j_conn.driver.session() as session:
            query = f"CREATE (n:{request.label}) SET n = $properties RETURN n"
            result = session.run(query, properties=request.properties)
            node = result.single()
            return {"success": True, "node": dict(node["n"])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"创建节点失败: {str(e)}")


@app.get("/api/neo4j/get-nodes")
async def get_nodes(label: str = None):
    """
    获取 Neo4j 节点
    
    Args:
        label: 节点标签（可选）
    """
    try:
        with neo4j_conn.driver.session() as session:
            if label:
                query = f"MATCH (n:{label}) RETURN n"
            else:
                query = "MATCH (n) RETURN n"
            result = session.run(query)
            nodes = [dict(record["n"]) for record in result]
            return {"success": True, "nodes": nodes}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取节点失败: {str(e)}")


@app.post("/api/neo4j/create-relationship")
async def create_relationship(
    start_label: str,
    start_property: dict,
    end_label: str,
    end_property: dict,
    relationship_type: str,
    rel_properties: dict = None
):
    """
    创建 Neo4j 关系
    
    Args:
        start_label: 起始节点标签
        start_property: 起始节点属性（用于匹配）
        end_label: 结束节点标签
        end_property: 结束节点属性（用于匹配）
        relationship_type: 关系类型
        rel_properties: 关系属性（可选）
    """
    try:
        with neo4j_conn.driver.session() as session:
            # 构建查询
            start_match = " AND ".join([f"s.{k} = ${k}_start" for k in start_property.keys()])
            end_match = " AND ".join([f"e.{k} = ${k}_end" for k in end_property.keys()])
            
            query = f"""
            MATCH (s:{start_label}) WHERE {start_match}
            MATCH (e:{end_label}) WHERE {end_match}
            CREATE (s)-[r:{relationship_type}]->(e)
            """
            
            if rel_properties:
                query += " SET r = $rel_properties"
            
            query += " RETURN r"
            
            # 构建参数
            params = {}
            for k, v in start_property.items():
                params[f"{k}_start"] = v
            for k, v in end_property.items():
                params[f"{k}_end"] = v
            if rel_properties:
                params["rel_properties"] = rel_properties
            
            result = session.run(query, **params)
            relationship = result.single()
            return {"success": True, "relationship": dict(relationship["r"])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"创建关系失败: {str(e)}")


# Chroma 数据库操作接口
class ChromaAddDocumentRequest(BaseModel):
    """添加文档请求模型"""
    collection_name: str
    documents: list
    metadatas: list = None
    ids: list = None


class ChromaQueryRequest(BaseModel):
    """查询文档请求模型"""
    collection_name: str
    query_texts: list
    n_results: int = 5
    where: dict = None
    where_document: dict = None


@app.post("/api/chroma/add-documents")
async def add_documents(request: ChromaAddDocumentRequest):
    """
    向 Chroma 集合添加文档
    
    Args:
        request: 添加文档请求
    """
    try:
        print(f"开始添加文档到集合: {request.collection_name}")
        print(f"文档数量: {len(request.documents)}")
        
        # 获取或创建集合
        collection = chroma_conn.get_or_create_collection(request.collection_name)
        
        # 尝试添加文档，使用较小的批量
        for i, doc in enumerate(request.documents):
            print(f"添加第 {i+1} 个文档")
            doc_id = request.ids[i] if request.ids else f"doc{i}"
            metadata = request.metadatas[i] if request.metadatas else None
            
            collection.add(
                documents=[doc],
                metadatas=[metadata] if metadata else None,
                ids=[doc_id]
            )
        
        print(f"成功添加 {len(request.documents)} 个文档到集合 {request.collection_name}")
        return {"success": True, "message": f"成功添加 {len(request.documents)} 个文档到集合 {request.collection_name}"}
    except Exception as e:
        print(f"添加文档失败: {str(e)}")
        raise HTTPException(status_code=500, detail=f"添加文档失败: {str(e)}")


@app.post("/api/chroma/query")
async def query_documents(request: ChromaQueryRequest):
    """
    查询 Chroma 集合中的文档
    
    Args:
        request: 查询文档请求
    """
    try:
        collection = chroma_conn.get_or_create_collection(request.collection_name)
        results = collection.query(
            query_texts=request.query_texts,
            n_results=request.n_results,
            where=request.where,
            where_document=request.where_document
        )
        return {"success": True, "results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"查询文档失败: {str(e)}")


@app.get("/api/chroma/collections")
async def list_collections():
    """
    获取 Chroma 所有集合
    """
    try:
        collections = chroma_conn.client.list_collections()
        collection_names = [col.name for col in collections]
        return {"success": True, "collections": collection_names}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取集合列表失败: {str(e)}")


@app.delete("/api/chroma/collection/{collection_name}")
async def delete_collection(collection_name: str):
    """
    删除 Chroma 集合
    
    Args:
        collection_name: 集合名称
    """
    try:
        chroma_conn.client.delete_collection(name=collection_name)
        return {"success": True, "message": f"成功删除集合 {collection_name}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"删除集合失败: {str(e)}")


@app.get("/api/chroma/test")
async def test_chroma():
    """
    测试 Chroma 数据库连接
    """
    try:
        # 测试创建集合
        collection = chroma_conn.get_or_create_collection("test_collection")
        return {"success": True, "message": "Chroma 数据库连接正常"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chroma 测试失败: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("SERVER_PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
