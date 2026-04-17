"""
FastAPI 后端服务
"""

from os import getenv
from chromadb.config import Settings
from chromadb import PersistentClient, Client
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel
from zhipuai import ZhipuAI
from lib.user_auth import UserAuthManager
from lib.neo4j_client import neo4j_conn
from lib.runtime_config import (
    ensure_directory,
    get_chroma_persist_dir,
    get_server_port,
    get_session_ttl_hours,
    get_user_auth_db_path,
    is_chroma_persistent,
    is_neo4j_required,
)
from lib.kg_query import query_knowledge_graph as kg_query
from neo4j import GraphDatabase

# 加载环境变量
load_dotenv()

app = FastAPI(title="智谱清言 API 服务", version="1.0.0")


def get_api_key() -> str:
    """获取 API Key"""
    api_key = getenv("ZHIPUAI_API_KEY")
    if not api_key:
        raise ValueError("未配置 ZHIPUAI_API_KEY 环境变量")
    return api_key


# 创建用户认证管理器
auth_manager = UserAuthManager(get_user_auth_db_path())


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
            print("正在初始化 Chroma 客户端...")

            # 创建一个简单的嵌入函数，避免下载模型
            class SimpleEmbeddingFunction:
                def __call__(self, texts):
                    # 简单的嵌入函数，返回固定长度的向量
                    return [[0.0 for _ in range(768)] for _ in texts]

            # 创建设置
            settings = Settings(
                anonymized_telemetry=False,
                is_persistent=True,
                persist_directory="./chroma_excel_db",
            )

            self.client = Client(settings=settings)
            print("Chroma 数据库连接成功（使用持久化存储）")

            if is_chroma_persistent():
                persist_dir = get_chroma_persist_dir()
                ensure_directory(persist_dir)
                self.client = PersistentClient(path=persist_dir)
                print(f"Chroma 数据库连接成功（持久化目录: {persist_dir}）")
                return

            settings = Settings(anonymized_telemetry=False, is_persistent=False)
            self.client = Client(settings=settings)
            print("Chroma 数据库连接成功（内存模式）")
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


def _required_env_status() -> dict:
    missing = []
    if not getenv("ZHIPUAI_API_KEY"):
        missing.append("ZHIPUAI_API_KEY")

    return {
        "ok": not missing,
        "required": ["ZHIPUAI_API_KEY"],
        "missing": missing,
    }


def _neo4j_readiness_status() -> dict:
    required = is_neo4j_required()
    configured = neo4j_conn.is_configured()

    if not configured:
        return {
            "ok": not required,
            "required": required,
            "configured": False,
            "blocking": required,
            "message": "Neo4j 环境变量未完整配置",
        }

    try:
        connection = neo4j_conn.verify_connectivity()
        return {
            "ok": True,
            "required": required,
            "configured": True,
            "blocking": required,
            "connection": connection,
        }
    except Exception as e:
        return {
            "ok": False,
            "required": required,
            "configured": True,
            "blocking": required,
            "message": f"Neo4j 连接失败: {str(e)}",
        }


def _chroma_readiness_status() -> dict:
    persistent = is_chroma_persistent()
    mode = "persistent" if persistent else "memory"
    client_ready = chroma_conn.client is not None

    return {
        "ok": client_ready,
        "mode": mode,
        "blocking": persistent,
        "message": "Chroma 客户端已初始化" if client_ready else "Chroma 客户端未初始化",
    }


def _build_readiness_payload() -> tuple[bool, dict]:
    env_status = _required_env_status()
    sqlite_status = auth_manager.get_storage_health()
    neo4j_status = _neo4j_readiness_status()
    chroma_status = _chroma_readiness_status()

    ready = (
        env_status["ok"]
        and sqlite_status["ok"]
        and (neo4j_status["ok"] or not neo4j_status["blocking"])
        and (chroma_status["ok"] or not chroma_status["blocking"])
    )

    payload = {
        "status": "ready" if ready else "not_ready",
        "checks": {
            "required_env": env_status,
            "sqlite": sqlite_status,
            "neo4j": neo4j_status,
            "chroma": chroma_status,
        },
        "config": {
            "server_port": get_server_port(),
            "session_ttl_hours": get_session_ttl_hours(),
            "neo4j_required": is_neo4j_required(),
            "chroma_persistent": is_chroma_persistent(),
        },
    }
    return ready, payload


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
        uri = getenv("NEO4J_URI")
        username = getenv("NEO4J_USERNAME")
        password = getenv("NEO4J_PASSWORD")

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
        if hasattr(self, "driver"):
            self.driver.close()


# 创建 Neo4j 连接实例
Neo4jConnection()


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
    rel_properties: dict = None,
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
            start_match = " AND ".join(
                [f"s.{k} = ${k}_start" for k in start_property.keys()]
            )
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


@app.get("/")
async def root():
    """根路径"""
    return {"message": "跨学科备课与案例交流系统 后端服务运行中", "docs": "/docs"}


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
        generate_stream(request.message, request.model), media_type="text/event-stream"
    )


@app.get("/health")
async def health_check():
    """健康检查"""
    return {"status": "healthy"}


@app.get("/ready")
async def readiness_check():
    """就绪检查。"""
    ready, payload = _build_readiness_payload()
    if ready:
        return payload
    return JSONResponse(status_code=503, content=payload)


@app.get("/api/neo4j/health")
async def neo4j_health_check():
    """测试 Neo4j 连通性，不影响主服务启动。"""
    if not neo4j_conn.is_configured():
        return {
            "success": False,
            "configured": False,
            "message": "Neo4j 环境变量未完整配置",
        }

    try:
        connection_info = neo4j_conn.verify_connectivity()
        return {
            "success": True,
            "configured": True,
            "message": "Neo4j 连接正常",
            "connection": connection_info,
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Neo4j 连接失败: {str(e)}")


# ==================== 用户认证 API ====================


class RegisterRequest(BaseModel):
    """用户注册请求模型"""

    username: str
    password: str
    nickname: str = None


class LoginRequest(BaseModel):
    """用户登录请求模型"""

    username: str
    password: str


class UpdatePasswordRequest(BaseModel):
    """更新密码请求模型"""

    old_password: str
    new_password: str


class UpdateUserInfoRequest(BaseModel):
    """更新用户信息请求模型"""

    nickname: str = None


class SetAdminRequest(BaseModel):
    """设置管理员状态请求模型"""

    is_admin: int
    new_password: str


@app.post("/api/auth/register")
async def register(request: RegisterRequest):
    """
    用户注册

    Args:
        request: 注册请求（包含用户名、密码、邮箱、昵称）
    """
    try:
        result = auth_manager.register_user(
            username=request.username,
            password=request.password,
            nickname=request.nickname,
        )

        if not result["success"]:
            raise HTTPException(status_code=400, detail=result["message"])

        return {
            "success": True,
            "message": result["message"],
            "user_id": result["user_id"],
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"注册失败: {str(e)}")


@app.post("/api/auth/login")
async def login(request: LoginRequest):
    """
    用户登录

    Args:
        request: 登录请求（包含用户名、密码）

    Returns:
        返回 session ID 和用户信息
    """
    try:
        result = auth_manager.login_user(
            username=request.username, password=request.password
        )

        if not result["success"]:
            raise HTTPException(status_code=401, detail=result["message"])

        return {
            "success": True,
            "message": result["message"],
            "session_id": result["session_id"],
            "user_id": result["user_id"],
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"登录失败: {str(e)}")


@app.post("/api/auth/logout")
async def logout(session_id: str = None):
    """
    用户登出

    Args:
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=400, detail="session_id 不能为空")

        result = auth_manager.logout_user(session_id)

        if not result["success"]:
            raise HTTPException(status_code=401, detail=result["message"])

        return {"success": True, "message": result["message"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"登出失败: {str(e)}")


@app.get("/api/auth/validate")
async def validate_session(session_id: str = None):
    """
    验证 session 是否有效

    Args:
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=400, detail="session_id 不能为空")

        result = auth_manager.validate_session(session_id)

        return {
            "valid": result["valid"],
            "user_id": result["user_id"],
            "username": result["username"],
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"验证失败: {str(e)}")


@app.get("/api/auth/user/{user_id}")
async def get_user(user_id: str, session_id: str = None):
    """
    获取用户信息

    Args:
        user_id: 用户 ID
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 只能获取自己的信息或管理员
        if session_info["user_id"] != user_id:
            raise HTTPException(status_code=403, detail="无权访问其他用户信息")

        result = auth_manager.get_user_info(user_id)

        if not result["success"]:
            raise HTTPException(status_code=404, detail=result["message"])

        return {"success": True, "user": result["user"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取用户信息失败: {str(e)}")


@app.put("/api/auth/password")
async def update_password(request: UpdatePasswordRequest, session_id: str = None):
    """
    更新密码

    Args:
        request: 包含旧密码和新密码
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        result = auth_manager.update_password(
            user_id=session_info["user_id"],
            old_password=request.old_password,
            new_password=request.new_password,
        )

        if not result["success"]:
            raise HTTPException(status_code=400, detail=result["message"])

        return {"success": True, "message": result["message"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"更新密码失败: {str(e)}")


@app.delete("/api/auth/user")
async def delete_user(password: str = None, session_id: str = None):
    """
    删除用户账户

    Args:
        password: 密码（验证）
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        if not password:
            raise HTTPException(status_code=400, detail="密码不能为空")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        result = auth_manager.delete_user(
            user_id=session_info["user_id"], password=password
        )

        if not result["success"]:
            raise HTTPException(status_code=400, detail=result["message"])

        return {"success": True, "message": result["message"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"删除用户失败: {str(e)}")


@app.put("/api/auth/user-info")
async def update_user_info(request: UpdateUserInfoRequest, session_id: str = None):
    """
    更新用户信息（昵称和邮箱）

    Args:
        request: 包含昵称和邮箱
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        result = auth_manager.update_user_info(
            user_id=session_info["user_id"],
            nickname=request.nickname,
        )

        if not result["success"]:
            raise HTTPException(status_code=400, detail=result["message"])

        return {"success": True, "message": result["message"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"更新用户信息失败: {str(e)}")


@app.post("/api/auth/admin/set-status")
async def set_admin_status(
    user_id: str = None, request: SetAdminRequest = None, session_id: str = None
):
    """
    设置用户管理员状态（仅管理员可操作）

    Args:
        user_id: 目标用户 ID
        request: 包含 is_admin 状态
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        if not user_id:
            raise HTTPException(status_code=400, detail="user_id 不能为空")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查操作者是否为管理员
        admin_info = auth_manager.get_user_info(session_info["user_id"])
        if not admin_info["success"] or not admin_info["user"]["is_admin"]:
            raise HTTPException(status_code=403, detail="只有管理员可以设置用户状态")

        result = auth_manager.set_admin_status(user_id, request.is_admin)

        if not result["success"]:
            raise HTTPException(status_code=400, detail=result["message"])

        return {"success": True, "message": result["message"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"设置管理员状态失败: {str(e)}")


@app.get("/api/auth/users")
async def get_users(is_admin: int = None, session_id: str = None):
    """
    获取用户列表（仅管理员可访问）

    Args:
        is_admin: 筛选条件（0=普通用户，1=管理员，None=全部）
        session_id: session ID
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查操作者是否为管理员
        admin_info = auth_manager.get_user_info(session_info["user_id"])
        if not admin_info["success"] or not admin_info["user"]["is_admin"]:
            raise HTTPException(status_code=403, detail="只有管理员可以查看用户列表")

        result = auth_manager.get_all_users(is_admin)

        if not result["success"]:
            raise HTTPException(status_code=400, detail=result["message"])

        return {"success": True, "users": result["users"], "count": result["count"]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取用户列表失败: {str(e)}")


# ==================== Chroma 数据库操作接口 ====================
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
                ids=[doc_id],
            )

        print(
            f"成功添加 {len(request.documents)} 个文档到集合 {request.collection_name}"
        )
        return {
            "success": True,
            "message": f"成功添加 {len(request.documents)} 个文档到集合 {request.collection_name}",
        }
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
            where_document=request.where_document,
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
        chroma_conn.get_or_create_collection("test_collection")
        return {"success": True, "message": "Chroma 数据库连接正常"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chroma 测试失败: {str(e)}")


# ==================== 知识图谱查询接口 ====================


class KGQueryRequest(BaseModel):
    """知识图谱查询请求模型"""

    queries: list[str]
    n_results: int = 8


@app.post("/api/kg/query")
async def kg_query_api(request: KGQueryRequest):
    """
    知识图谱语义查询接口

    流程：自然语言 -> SiliconFlow embedding -> Chroma 检索 -> Neo4j 查询 -> 返回 JSON 节点/关系

    Args:
        request.queries: 自然语言查询语句列表
        request.n_results: 每个查询返回的匹配结果数（默认3）

    Returns:
        合并去重后的节点和关系数据
    """
    try:
        results = kg_query(request.queries, n_results=request.n_results)

        # 合并并去重 nodes 和 links
        nodes_map = {}
        links_set = []
        links_seen = set()

        for item in results:
            # 去重合并 nodes
            for node in item.get("nodes", []):
                node_id = node.get("id")
                if node_id and node_id not in nodes_map:
                    nodes_map[node_id] = node

            # 去重合并 links
            for link in item.get("links", []):
                link_key = (link.get("source"), link.get("target"), link.get("type"))
                if link_key not in links_seen:
                    links_seen.add(link_key)
                    links_set.append(link)

        return {
            "success": True,
            "nodes": list(nodes_map.values()),
            "links": links_set,
        }
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"知识图谱查询失败: {str(e)}")


@app.post("/api/kg/query/single")
async def kg_query_single_api(query: str, n_results: int = 8):
    """
    知识图谱单条语义查询接口（快捷方法）

    Args:
        query: 自然语言查询语句
        n_results: 返回匹配数（默认3）
    """
    try:
        results = kg_query([query], n_results=n_results)
        return {"success": True, "result": results[0] if results else {}}
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"知识图谱查询失败: {str(e)}")


if __name__ == "__main__":
    import uvicorn

    port = get_server_port()
    uvicorn.run(app, host="0.0.0.0", port=port)
