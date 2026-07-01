"""
FastAPI 后端服务
"""

from datetime import datetime, timezone
import os
from os import getenv
import re

from bson.objectid import ObjectId
from chromadb import Client, PersistentClient
from chromadb.config import Settings
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel
from pymongo import MongoClient
from zhipuai import ZhipuAI

try:
    from lib.kg_query import query_knowledge_graph as kg_query
    from lib.neo4j_client import neo4j_conn
    from lib.runtime_config import (
        ensure_directory,
        get_chroma_persist_dir,
        get_chroma_resource_persist_dir,
        get_server_port,
        get_session_ttl_hours,
        get_user_auth_db_path,
        is_chroma_persistent,
        is_demo_mode,
        is_neo4j_required,
    )
    from lib.user_auth import UserAuthManager
except ModuleNotFoundError:
    # Backward compatibility for images using the legacy flat module layout.
    from kg_query import query_knowledge_graph as kg_query
    from neo4j_client import neo4j_conn
    from runtime_config import (
        ensure_directory,
        get_chroma_persist_dir,
        get_chroma_resource_persist_dir,
        get_server_port,
        get_session_ttl_hours,
        get_user_auth_db_path,
        is_chroma_persistent,
        is_demo_mode,
        is_neo4j_required,
    )
    from user_auth import UserAuthManager

# 加载环境变量
load_dotenv()

app = FastAPI(title="智谱清言 API 服务", version="1.0.0")

# 启动期安全检查
if is_demo_mode():
    print("⚠️  警告：DEMO_MODE=true，所有认证检查已禁用！生产环境请勿使用！", flush=True)


def get_api_key() -> str:
    """获取 API Key"""
    api_key = getenv("ZHIPUAI_API_KEY")
    if not api_key:
        raise ValueError("未配置 ZHIPUAI_API_KEY 环境变量")
    return api_key


# 创建用户认证管理器
auth_manager = UserAuthManager(get_user_auth_db_path())


# Chroma 数据库连接（用于知识图谱）
class ChromaKGConnection:
    """Chroma 数据库连接管理 - 用于知识图谱"""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialize()
        return cls._instance

    def _initialize(self):
        """初始化 Chroma 客户端（用于知识图谱）"""
        try:
            print("正在初始化 Chroma 知识图谱客户端...")

            if is_chroma_persistent():
                persist_dir = get_chroma_persist_dir()
                ensure_directory(persist_dir)
                self.client = PersistentClient(path=persist_dir)
                print(f"Chroma 知识图谱数据库连接成功（持久化目录: {persist_dir}）")
            else:
                settings = Settings(anonymized_telemetry=False, is_persistent=False)
                self.client = Client(settings=settings)
                print("Chroma 知识图谱数据库连接成功（内存模式）")
        except Exception as e:
            print(f"Chroma 知识图谱数据库连接失败: {str(e)}")
            self.client = None

    def _ensure_connected(self):
        """若连接断开，尝试重新初始化（lazy reinit）。"""
        if self.client is not None:
            return
        print("[ChromaKG] 尝试重新连接...", flush=True)
        self._initialize()

    def get_or_create_collection(self, collection_name):
        """获取或创建集合"""
        self._ensure_connected()
        if not self.client:
            raise ValueError("Chroma 知识图谱客户端未初始化")

        try:
            print(f"正在获取或创建集合: {collection_name}")
            collection = self.client.get_or_create_collection(name=collection_name)
            print(f"集合 {collection_name} 创建/获取成功")
            return collection
        except Exception as e:
            print(f"创建/获取集合失败: {str(e)}")
            raise


# Chroma 数据库连接（用于资源查询）
class ChromaResourceConnection:
    """Chroma 数据库连接管理 - 用于资源查询"""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialize()
        return cls._instance

    def _initialize(self):
        """初始化 Chroma 客户端（用于资源查询）"""
        try:
            print("正在初始化 Chroma 资源查询客户端...")

            # 使用环境变量配置
            persist_dir = get_chroma_resource_persist_dir()  # 使用环境变量配置资源数据库目录
            ensure_directory(persist_dir)

            # 创建持久化客户端，使用默认的嵌入函数
            self.client = PersistentClient(path=persist_dir)
            print(f"Chroma 资源查询数据库连接成功（持久化目录: {persist_dir}）")
        except Exception as e:
            print(f"Chroma 资源查询数据库连接失败: {str(e)}")
            self.client = None

    def _ensure_connected(self):
        """若连接断开，尝试重新初始化（lazy reinit）。"""
        if self.client is not None:
            return
        print("[ChromaRes] 尝试重新连接...", flush=True)
        self._initialize()

    def get_or_create_collection(self, collection_name):
        """获取或创建集合"""
        self._ensure_connected()
        if not self.client:
            raise ValueError("Chroma 资源查询客户端未初始化")

        try:
            print(f"正在获取或创建集合: {collection_name}")
            collection = self.client.get_or_create_collection(name=collection_name)
            print(f"集合 {collection_name} 创建/获取成功")
            return collection
        except Exception as e:
            print(f"创建/获取集合失败: {str(e)}")
            raise


# 创建 Chroma 连接实例
chroma_kg_conn = ChromaKGConnection()
chroma_resource_conn = ChromaResourceConnection()


# MongoDB 数据库连接
class MongoDBConnection:
    """MongoDB 数据库连接管理"""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialize()
        return cls._instance

    def _initialize(self):
        """初始化 MongoDB 客户端"""
        try:
            print("正在初始化 MongoDB 客户端...")

            # 从环境变量获取 MongoDB 连接信息
            mongo_uri = getenv("MONGODB_URI", "mongodb://localhost:27017")
            db_name = getenv("MONGODB_DB", "prep_system")

            # 创建客户端（带短超时，避免启动卡住）
            self.client = MongoClient(mongo_uri, serverSelectionTimeoutMS=3000)
            # 验证连接（MongoClient 是 lazy 的，需要 ping 才真正连接）
            self.client.admin.command("ping")
            # 获取数据库
            self.db = self.client[db_name]
            # 获取集合
            self.plans_collection = self.db["prep_plans"]
            self.cases_collection = self.db["teaching_cases"]

            print(f"MongoDB 数据库连接成功（数据库: {db_name}）")
        except Exception as e:
            print(f"⚠️  MongoDB 数据库连接失败: {str(e)}")
            print("   Plans/Cases API 将不可用，但服务将继续运行", flush=True)
            # 即使连接失败，也不阻止服务启动
            self.client = None
            self.db = None
            self.plans_collection = None
            self.cases_collection = None

    def _ensure_connected(self):
        """若连接已断开，尝试重新初始化（lazy reinit）。"""
        if self.client is not None:
            return
        print("[MongoDB] 尝试重新连接...", flush=True)
        self._initialize()

    def get_plans_collection(self):
        """获取备课方案集合"""
        self._ensure_connected()
        if not self.plans_collection:
            raise ValueError("MongoDB 客户端未初始化")
        return self.plans_collection

    def get_cases_collection(self):
        """获取教学案例集合"""
        self._ensure_connected()
        if not self.cases_collection:
            raise ValueError("MongoDB 客户端未初始化")
        return self.cases_collection


# 创建 MongoDB 连接实例
mongo_conn = MongoDBConnection()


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
    kg_client_ready = chroma_kg_conn.client is not None
    resource_client_ready = chroma_resource_conn.client is not None

    return {
        "ok": kg_client_ready and resource_client_ready,
        "mode": mode,
        "blocking": persistent,
        "message": "Chroma 客户端已初始化"
        if (kg_client_ready and resource_client_ready)
        else "Chroma 客户端未初始化",
    }


def _mongodb_readiness_status() -> dict:
    client_ready = mongo_conn.client is not None
    return {
        "ok": client_ready,
        "blocking": False,  # MongoDB 不是必需的
        "message": "MongoDB 客户端已初始化" if client_ready else "MongoDB 客户端未初始化",
    }


def _build_readiness_payload() -> tuple[bool, dict]:
    env_status = _required_env_status()
    sqlite_status = auth_manager.get_storage_health()
    neo4j_status = _neo4j_readiness_status()
    chroma_status = _chroma_readiness_status()
    mongodb_status = _mongodb_readiness_status()

    ready = (
        env_status["ok"]
        and sqlite_status["ok"]
        and (neo4j_status["ok"] or not neo4j_status["blocking"])
        and (chroma_status["ok"] or not chroma_status["blocking"])
        and (mongodb_status["ok"] or not mongodb_status["blocking"])
    )

    payload = {
        "status": "ready" if ready else "not_ready",
        "checks": {
            "required_env": env_status,
            "sqlite": sqlite_status,
            "neo4j": neo4j_status,
            "chroma": chroma_status,
            "mongodb": mongodb_status,
        },
        "config": {
            "server_port": get_server_port(),
            "session_ttl_hours": get_session_ttl_hours(),
            "neo4j_required": is_neo4j_required(),
            "chroma_persistent": is_chroma_persistent(),
        },
    }
    return ready, payload


class ChatRequest(BaseModel):
    """聊天请求模型"""

    message: str
    model: str = "glm-4"
    stream: bool = True


def generate_stream(message: str, model: str = "glm-4"):
    """生成流式响应（含 SSE 心跳保活，防止前端超时）"""
    import time as _time

    # 立即发送确认，让前端知道连接已建立
    yield ": connected\n\n"

    _last_heartbeat = _time.time()
    _heartbeat_interval = 8  # 每 8 秒发送心跳，远低于前端 30s 超时

    try:
        api_key = get_api_key()
        client = ZhipuAI(api_key=api_key, timeout=120.0)

        response = client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": message}],
            stream=True,
        )

        for chunk in response:
            now = _time.time()
            if now - _last_heartbeat >= _heartbeat_interval:
                yield ": heartbeat\n\n"
                _last_heartbeat = now

            if chunk.choices[0].delta.content:
                content = chunk.choices[0].delta.content
                yield f"data: {content}\n\n"
                _last_heartbeat = _time.time()  # 有实际内容时重置心跳计时

        yield "data: [DONE]\n\n"

    except Exception as e:
        print(f"[SSE] 流式响应异常: {e}", flush=True)
        yield "data: [ERROR] 服务内部错误，请稍后重试\n\n"


# Neo4j 数据库操作接口
class CreateNodeRequest(BaseModel):
    """创建节点请求模型"""

    label: str
    properties: dict


def _validate_cypher_identifier(value: str, field_name: str) -> str:
    """校验 Cypher 标识符（label / relationship_type），防止注入。

    仅允许字母、数字、下划线，且必须以字母或下划线开头。
    """
    import re as _re

    if not _re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", value):
        raise HTTPException(
            status_code=400,
            detail=f"{field_name} 包含非法字符，仅允许字母、数字和下划线",
        )
    return value


def _get_neo4j_driver():
    """按需获取 Neo4j 驱动，并将配置缺失映射为 503。"""
    try:
        return neo4j_conn.get_driver()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/neo4j/create-node")
async def create_node(request: CreateNodeRequest, session_id: str = None):
    """
    创建 Neo4j 节点

    Args:
        request: 创建节点请求
        session_id: session ID（验证）
    """
    if not session_id or not auth_manager.validate_session(session_id).get("valid"):
        raise HTTPException(status_code=401, detail="未登录或 session 已过期")
    _validate_cypher_identifier(request.label, "label")
    try:
        with _get_neo4j_driver().session() as session:
            query = f"CREATE (n:`{request.label}`) SET n = $properties RETURN n"
            result = session.run(query, properties=request.properties)
            node = result.single()
            return {"success": True, "node": dict(node["n"])}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"创建节点失败: {str(e)}")


@app.get("/api/neo4j/get-nodes")
async def get_nodes(label: str = None, session_id: str = None):
    """
    获取 Neo4j 节点

    Args:
        label: 节点标签（可选）
        session_id: session ID（验证）
    """
    if not session_id or not auth_manager.validate_session(session_id).get("valid"):
        raise HTTPException(status_code=401, detail="未登录或 session 已过期")
    if label:
        _validate_cypher_identifier(label, "label")
    try:
        with _get_neo4j_driver().session() as session:
            if label:
                query = f"MATCH (n:`{label}`) RETURN n"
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
    session_id: str = None,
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
        session_id: session ID（验证）
    """
    if not session_id or not auth_manager.validate_session(session_id).get("valid"):
        raise HTTPException(status_code=401, detail="未登录或 session 已过期")
    _validate_cypher_identifier(start_label, "start_label")
    _validate_cypher_identifier(end_label, "end_label")
    _validate_cypher_identifier(relationship_type, "relationship_type")
    try:
        with _get_neo4j_driver().session() as session:
            # 构建查询
            start_match = " AND ".join([f"s.{k} = ${k}_start" for k in start_property.keys()])
            end_match = " AND ".join([f"e.{k} = ${k}_end" for k in end_property.keys()])

            query = f"""
            MATCH (s:`{start_label}`) WHERE {start_match}
            MATCH (e:`{end_label}`) WHERE {end_match}
            CREATE (s)-[r:`{relationship_type}`]->(e)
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
            client = ZhipuAI(api_key=api_key, timeout=120.0)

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


@app.get("/api/mongodb/health")
async def mongodb_health_check():
    """测试 MongoDB 连通性，不影响主服务启动。"""
    try:
        if mongo_conn.client is None:
            return {
                "success": False,
                "message": "MongoDB 客户端未初始化",
            }

        # 测试连接
        mongo_conn.client.admin.command("ping")
        return {
            "success": True,
            "message": "MongoDB 连接正常",
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"MongoDB 连接失败: {str(e)}")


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
    if is_demo_mode():
        return {
            "success": True,
            "message": "演示模式：注册成功",
            "user_id": "demo-user-id",
        }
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
    if is_demo_mode():
        return {
            "success": True,
            "message": "演示模式：登录成功",
            "session_id": "demo-session-id",
            "user_id": "demo-user-id",
        }
    try:
        result = auth_manager.login_user(username=request.username, password=request.password)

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
    if is_demo_mode():
        return {
            "valid": True,
            "user_id": "demo-user-id",
            "username": "demo-user",
        }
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

        result = auth_manager.delete_user(user_id=session_info["user_id"], password=password)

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
        collection = chroma_kg_conn.get_or_create_collection(request.collection_name)

        # 尝试添加文档，使用较小的批量
        for i, doc in enumerate(request.documents):
            print(f"添加第 {i + 1} 个文档")
            doc_id = request.ids[i] if request.ids else f"doc{i}"
            metadata = request.metadatas[i] if request.metadatas else None

            collection.add(
                documents=[doc],
                metadatas=[metadata] if metadata else None,
                ids=[doc_id],
            )

        print(f"成功添加 {len(request.documents)} 个文档到集合 {request.collection_name}")
        return {
            "success": True,
            "message": f"成功添加 {len(request.documents)} 个文档到集合 {request.collection_name}",
        }
    except Exception as e:
        print(f"添加文档失败: {str(e)}")
        raise HTTPException(status_code=500, detail=f"添加文档失败: {str(e)}")


class ChromaQueryRequest(BaseModel):
    """查询文档请求模型"""

    collection_name: str
    query_texts: list
    n_results: int = 6
    where: dict = None
    where_document: dict = None


class ResourceURLQueryRequest(BaseModel):
    """查询资源URL请求模型"""

    resource_name: str
    collection_name: str = "car_course"
    n_results: int = 3


@app.post("/api/chroma/query")
async def query_documents(request: ChromaQueryRequest):
    """
    查询 Chroma 集合中的文档

    Args:
        request: 查询文档请求
    """
    try:
        collection = chroma_kg_conn.get_or_create_collection(request.collection_name)
        results = collection.query(
            query_texts=request.query_texts,
            n_results=request.n_results,
            where=request.where,
            where_document=request.where_document,
        )
        return {"success": True, "results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"查询文档失败: {str(e)}")


@app.post("/api/resource/query-url")
async def query_resource_url(request: ResourceURLQueryRequest):
    """
    根据资源名称查询对应的URL链接

    Args:
        request: 资源URL查询请求
    """
    try:
        collection = chroma_resource_conn.get_or_create_collection(request.collection_name)
        results = collection.query(
            query_texts=[request.resource_name],
            n_results=request.n_results,
            include=["documents", "metadatas"],
        )

        # 从查询结果中提取URL
        urls = []
        if results and results.get("documents"):
            for docs in results["documents"]:
                for doc in docs:
                    # 文档格式: "主题, URL"
                    if isinstance(doc, str):
                        parts = doc.split(",")
                        if len(parts) >= 2:
                            # 提取URL（从第二个部分开始，因为URL可能包含逗号）
                            url_part = ",".join(parts[1:]).strip()
                            # 使用正则表达式提取URL
                            url_pattern = r"https?://[^\s]+"
                            found_urls = re.findall(url_pattern, url_part)
                            if found_urls:
                                urls.append(found_urls[0])

        return {
            "success": True,
            "resource_name": request.resource_name,
            "urls": list(set(urls)),  # 去重
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"查询资源URL失败: {str(e)}")


class NationalResourceQueryRequest(BaseModel):
    """查询国平台资源请求模型"""

    topic: str
    n_results: int = 6


@app.post("/api/resource/query-national-resources")
async def query_national_resources(request: NationalResourceQueryRequest):
    """
    根据主题查询资源

    流程：
    1. 查询 car_course 和 teaching_designs 两个集合
    2. 使用向量距离 + 关键词进行 rerank
    3. 数量不足时使用 AI 生成补充
    4. 返回分组资源列表

    Args:
        request: 查询请求
    """
    try:

        def safe_query(collection, query_text, n_results=10, get_all=False):
            """安全查询封装"""
            try:
                if collection.count() == 0:
                    return [], [], []

                if get_all:
                    # 获取集合所有文档！！不向量搜索！
                    res = collection.get(include=["documents", "metadatas"])
                    docs = res.get("documents", [])
                    metas = res.get("metadatas", [])
                    # dists 全填0
                    dists = [0] * len(docs)
                    return docs, metas, dists
                else:
                    res = collection.query(
                        query_texts=[query_text],
                        n_results=n_results,
                        include=["documents", "metadatas", "distances"],
                    )

                    docs = res.get("documents") or [[]]
                    metas = res.get("metadatas") or [[]]
                    dists = res.get("distances") or [[]]

                    return docs[0], metas[0], dists[0]
            except Exception as e:
                print(f"Chroma 查询失败: {e}")
                return [], [], []

        def simple_rerank(query, docs, metas, dists, resource_type):
            """简单 rerank（向量 + 关键词）"""
            results = []
            query_lower = query.lower()
            query_chars = set(query_lower.replace(" ", ""))

            def extract_chinese_words(text, lengths=None):
                if lengths is None:
                    lengths = [2, 3, 4]
                words = set()
                for length in lengths:
                    for i in range(len(text) - length + 1):
                        word = text[i : i + length]
                        if re.match(r"[\u4e00-\u9fa5]+$", word):
                            words.add(word)
                return words

            for i, doc in enumerate(docs):
                meta = metas[i] if i < len(metas) else {}
                dist = dists[i] if i < len(dists) else 1.0

                # 匹配文本：其他科普用整个doc，国平台只用标题
                match_text = ""
                if resource_type == "其他科普资源":
                    match_text = (doc or "").lower()
                else:
                    tl1 = meta.get("title_level_1", "").lower()
                    tl2 = meta.get("title_level_2", "").lower()
                    tl3 = meta.get("title_level_3", "").lower()
                    match_text = f"{tl1} {tl2} {tl3}".strip()

                # 优先匹配标题里的核心词（物理、汽车等！
                keyword_score = 0
                if query_lower in match_text:
                    keyword_score = 1.0
                else:
                    # 检查重要关键词给更高分
                    # 例如：如果查询的核心词匹配度
                    # 物理、汽车等！
                    # 2字符匹配也给一定分
                    common_chars = query_chars & set(match_text)
                    if len(common_chars) >= 2:
                        keyword_score = 0.5
                        # 额外给高优先级：物理车等！！
                        # 关键词优先级！
                        if "物理" in query_lower and "物理" in match_text:
                            keyword_score = 0.9
                        if "汽车" in query_lower and "汽车" in match_text:
                            keyword_score = 0.9

                score = (1 - dist) * 0.3 + keyword_score * 0.7

                if score > 0:
                    url = meta.get("url")
                    name = ""

                    if resource_type == "其他科普资源":
                        if isinstance(doc, str):
                            parts = doc.split(",")
                            name = parts[0].strip()
                            if len(parts) >= 2:
                                url_part = ",".join(parts[1:]).strip()
                                url_pattern = r"https?://[^\s]+"
                                found_urls = re.findall(url_pattern, url_part)
                                if found_urls:
                                    url = found_urls[0]
                    else:
                        tl1 = meta.get("title_level_1", "")
                        tl2 = meta.get("title_level_2", "")
                        tl3 = meta.get("title_level_3", "")
                        name = " ".join([tl1, tl2, tl3]).strip()

                    site_name = resource_type
                    if url:
                        if "zhihu" in url:
                            site_name = "知乎"
                        elif "csdn" in url:
                            site_name = "CSDN"
                        elif "bilibili" in url:
                            site_name = "哔哩哔哩"
                        elif "haokan.baidu" in url:
                            site_name = "百度好看"
                        elif "baidu" in url:
                            site_name = "百度"
                        elif "cctv" in url:
                            site_name = "央视网"
                        elif "eduyun" in url or "jpk" in url:
                            site_name = "国平台资源"

                    results.append(
                        {
                            "name": name,
                            "url": url,
                            "description": "",
                            "type": site_name,
                            "score": score,
                        }
                    )

            results.sort(key=lambda x: x["score"], reverse=True)
            return results

        def ai_generate(n, resource_type):
            try:
                prompt = f"""
主题：{request.topic}
生成 {n} 个{resource_type}推荐，返回JSON数组：
[{{"name":"", "description":""}}]
"""

                client = ZhipuAI(api_key=get_api_key(), timeout=120.0)
                res = client.chat.completions.create(
                    model="glm-4",
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.7,
                )

                import json
                import re

                match = re.search(r"\[.*\]", res.choices[0].message.content, re.DOTALL)
                if match:
                    data = json.loads(match.group(0))
                    return [
                        {
                            "name": d.get("name"),
                            "url": None,
                            "description": d.get("description", ""),
                            "type": resource_type,
                            "ai": True,
                        }
                        for d in data[:n]
                    ]

            except Exception as e:
                print("AI生成失败:", e)

            return []

        print(f"\n==== 查询主题: {request.topic} ====")

        car_collection = chroma_resource_conn.get_or_create_collection("car_course")
        teach_collection = chroma_resource_conn.get_or_create_collection("teaching_designs")

        # 两个集合都获取所有文档，不向量搜索！
        car_docs, car_metas, car_dists = safe_query(
            car_collection, request.topic, 100, get_all=True
        )
        teach_docs, teach_metas, teach_dists = safe_query(
            teach_collection, request.topic, 100, get_all=True
        )

        print(f"car_docs 数量: {len(car_docs)}, 内容: {car_docs}")
        print(f"teach_docs 数量: {len(teach_docs)}, 前3条: {teach_docs[:3]}")

        car_results = simple_rerank(request.topic, car_docs, car_metas, car_dists, "其他科普资源")
        teach_results = simple_rerank(
            request.topic, teach_docs, teach_metas, teach_dists, "国平台资源"
        )

        print(f"car_results 数量: {len(car_results)}")

        car_results = car_results[: request.n_results]
        teach_results = teach_results[: request.n_results]

        if len(car_results) < request.n_results:
            car_results += ai_generate(request.n_results - len(car_results), "其他科普资源")

        if len(teach_results) < request.n_results:
            teach_results += ai_generate(request.n_results - len(teach_results), "国平台资源")

        return {
            "success": True,
            "resources": {"其他科普资源": car_results, "国平台资源": teach_results},
        }

    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/chroma/collections")
async def list_collections():
    """
    获取 Chroma 所有集合
    """
    try:
        collections = chroma_kg_conn.client.list_collections()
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
        chroma_kg_conn.client.delete_collection(name=collection_name)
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
        chroma_kg_conn.get_or_create_collection("test_collection")
        return {"success": True, "message": "Chroma 数据库连接正常"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chroma 测试失败: {str(e)}")


# ==================== 备课方案 API ====================


class PrepPlanRequest(BaseModel):
    """备课方案请求模型"""

    title: str
    topic: str
    content: dict
    user_id: str
    current_step: str = None


class PrepPlanUpdateRequest(BaseModel):
    """备课方案更新请求模型"""

    title: str = None
    topic: str = None
    content: dict = None
    current_step: str = None


@app.post("/api/plans")
async def create_prep_plan(request: PrepPlanRequest, session_id: str = None):
    """
    创建备课方案

    Args:
        request: 备课方案请求
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 验证用户 ID 匹配
        if session_info["user_id"] != request.user_id:
            raise HTTPException(status_code=403, detail="无权为其他用户创建备课方案")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.plans_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.plans_collection

        # 创建备课方案
        plan = {
            "title": request.title,
            "topic": request.topic,
            "content": request.content,
            "user_id": request.user_id,
            "current_step": request.current_step,
            "created_at": datetime.now(tz=timezone.utc),
            "updated_at": datetime.now(tz=timezone.utc),
        }

        # 插入到 MongoDB
        result = collection.insert_one(plan)

        return {"success": True, "message": "备课方案创建成功", "plan_id": str(result.inserted_id)}
    except HTTPException:
        raise
    except ValueError as e:
        print(f"数据库连接失败: {str(e)}")
        raise HTTPException(status_code=503, detail=f"数据库连接失败: {str(e)}")
    except Exception as e:
        print(f"创建备课方案失败: {str(e)}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"创建备课方案失败: {str(e)}")


@app.get("/api/plans")
async def get_prep_plans(user_id: str = None, session_id: str = None):
    """
    获取用户的备课方案列表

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

        # 验证用户 ID 匹配
        if session_info["user_id"] != user_id:
            raise HTTPException(status_code=403, detail="无权访问其他用户的备课方案")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.plans_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.plans_collection

        # 查询用户的备课方案
        plans = list(collection.find({"user_id": user_id}).sort("created_at", -1))

        # 转换 ObjectId 为字符串
        for plan in plans:
            plan["_id"] = str(plan["_id"])

        return {"success": True, "plans": plans, "count": len(plans)}
    except HTTPException:
        raise
    except ValueError as e:
        print(f"数据库连接失败: {str(e)}")
        raise HTTPException(status_code=503, detail=f"数据库连接失败: {str(e)}")
    except Exception as e:
        print(f"获取备课方案失败: {str(e)}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"获取备课方案失败: {str(e)}")


@app.get("/api/plans/{plan_id}")
async def get_prep_plan(plan_id: str, session_id: str = None):
    """
    获取单个备课方案

    Args:
        plan_id: 备课方案 ID
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.plans_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.plans_collection

        # 查询备课方案
        plan = collection.find_one({"_id": ObjectId(plan_id)})

        if not plan:
            raise HTTPException(status_code=404, detail="备课方案不存在")

        # 验证用户权限
        if plan["user_id"] != session_info["user_id"]:
            raise HTTPException(status_code=403, detail="无权访问此备课方案")

        # 转换 ObjectId 为字符串
        plan["_id"] = str(plan["_id"])

        return {"success": True, "plan": plan}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取备课方案失败: {str(e)}")


@app.put("/api/plans/{plan_id}")
async def update_prep_plan(plan_id: str, request: PrepPlanUpdateRequest, session_id: str = None):
    """
    更新备课方案

    Args:
        plan_id: 备课方案 ID
        request: 更新请求
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.plans_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.plans_collection

        # 查询备课方案
        plan = collection.find_one({"_id": ObjectId(plan_id)})

        if not plan:
            raise HTTPException(status_code=404, detail="备课方案不存在")

        # 验证用户权限
        if plan["user_id"] != session_info["user_id"]:
            raise HTTPException(status_code=403, detail="无权修改此备课方案")

        # 准备更新数据
        update_data = {}
        if request.title is not None:
            update_data["title"] = request.title
        if request.topic is not None:
            update_data["topic"] = request.topic
        if request.content is not None:
            update_data["content"] = request.content
        if request.current_step is not None:
            update_data["current_step"] = request.current_step
        update_data["updated_at"] = datetime.now(tz=timezone.utc)

        # 更新备课方案
        collection.update_one({"_id": ObjectId(plan_id)}, {"$set": update_data})

        return {"success": True, "message": "备课方案更新成功"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"更新备课方案失败: {str(e)}")


@app.delete("/api/plans/{plan_id}")
async def delete_prep_plan(plan_id: str, session_id: str = None):
    """
    删除备课方案

    Args:
        plan_id: 备课方案 ID
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.plans_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.plans_collection

        # 验证方案存在且用户有权限
        plan = collection.find_one({"_id": ObjectId(plan_id)})
        if not plan:
            raise HTTPException(status_code=404, detail="备课方案不存在")

        if plan["user_id"] != session_info["user_id"]:
            raise HTTPException(status_code=403, detail="无权删除此备课方案")

        # 删除方案
        collection.delete_one({"_id": ObjectId(plan_id)})

        return {"success": True, "message": "备课方案删除成功"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"删除备课方案失败: {str(e)}")


# ==================== 教学案例 API ====================


class TeachingCaseRequest(BaseModel):
    """教学案例请求模型"""

    id: str
    themeId: str
    title: str
    grade: str
    subjects: list[str]
    content: dict
    author: str


class TeachingCaseUpdateRequest(BaseModel):
    """教学案例更新请求模型"""

    title: str = None
    grade: str = None
    subjects: list[str] = None
    content: dict = None


class CommentRequest(BaseModel):
    """评论请求模型"""

    author: str
    content: str


@app.get("/api/cases")
async def get_teaching_cases():
    """
    获取所有教学案例
    """
    try:
        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 查询所有案例
        cases = list(collection.find())

        # 转换 ObjectId 为字符串
        for case in cases:
            case["_id"] = str(case["_id"])

        return {"success": True, "cases": cases}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取教学案例失败: {str(e)}")


@app.get("/api/cases/{case_id}")
async def get_teaching_case(case_id: str):
    """
    获取教学案例详情

    Args:
        case_id: 案例 ID
    """
    try:
        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 查询案例
        case = collection.find_one({"id": case_id})

        if not case:
            raise HTTPException(status_code=404, detail="教学案例不存在")

        # 增加浏览量
        collection.update_one({"id": case_id}, {"$inc": {"views": 1}})

        # 重新获取更新后的案例
        case = collection.find_one({"id": case_id})

        # 转换 ObjectId 为字符串
        case["_id"] = str(case["_id"])

        return {"success": True, "case": case}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"获取教学案例失败: {str(e)}")


@app.post("/api/cases")
async def create_teaching_case(request: TeachingCaseRequest, session_id: str = None):
    """
    创建教学案例

    Args:
        request: 教学案例请求
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 检查案例是否已存在
        existing_case = collection.find_one({"id": request.id})
        if existing_case:
            raise HTTPException(status_code=400, detail="案例 ID 已存在")

        # 创建案例
        case = {
            "id": request.id,
            "themeId": request.themeId,
            "title": request.title,
            "grade": request.grade,
            "subjects": request.subjects,
            "content": request.content,
            "author": request.author,
            "createdAt": datetime.now(tz=timezone.utc).isoformat(),
            "updatedAt": datetime.now(tz=timezone.utc).isoformat(),
            "views": 0,
            "likes": 0,
            "comments": [],
        }

        # 插入到 MongoDB
        collection.insert_one(case)

        return {"success": True, "message": "教学案例创建成功", "case_id": request.id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"创建教学案例失败: {str(e)}")


@app.put("/api/cases/{case_id}")
async def update_teaching_case(
    case_id: str, request: TeachingCaseUpdateRequest, session_id: str = None
):
    """
    更新教学案例

    Args:
        case_id: 案例 ID
        request: 更新请求
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 检查案例是否存在
        case = collection.find_one({"id": case_id})
        if not case:
            raise HTTPException(status_code=404, detail="教学案例不存在")

        # 准备更新数据
        update_data = {}
        if request.title is not None:
            update_data["title"] = request.title
        if request.grade is not None:
            update_data["grade"] = request.grade
        if request.subjects is not None:
            update_data["subjects"] = request.subjects
        if request.content is not None:
            update_data["content"] = request.content

        update_data["updatedAt"] = datetime.now(tz=timezone.utc).isoformat()

        # 更新案例
        collection.update_one({"id": case_id}, {"$set": update_data})

        return {"success": True, "message": "教学案例更新成功"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"更新教学案例失败: {str(e)}")


@app.delete("/api/cases/{case_id}")
async def delete_teaching_case(case_id: str, session_id: str = None):
    """
    删除教学案例

    Args:
        case_id: 案例 ID
        session_id: session ID（验证）
    """
    try:
        if not session_id:
            raise HTTPException(status_code=401, detail="未登录")

        # 验证 session
        session_info = auth_manager.validate_session(session_id)
        if not session_info["valid"]:
            raise HTTPException(status_code=401, detail="session 已过期或无效")

        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 检查案例是否存在
        case = collection.find_one({"id": case_id})
        if not case:
            raise HTTPException(status_code=404, detail="教学案例不存在")

        # 删除案例
        collection.delete_one({"id": case_id})

        return {"success": True, "message": "教学案例删除成功"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"删除教学案例失败: {str(e)}")


@app.post("/api/cases/{case_id}/comments")
async def add_comment(case_id: str, request: CommentRequest):
    """
    添加评论到教学案例

    Args:
        case_id: 案例 ID
        request: 评论请求
    """
    try:
        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 检查案例是否存在
        case = collection.find_one({"id": case_id})
        if not case:
            raise HTTPException(status_code=404, detail="教学案例不存在")

        # 创建评论
        comment = {
            "id": f"c{int(datetime.now(tz=timezone.utc).timestamp() * 1000)}",
            "author": request.author,
            "content": request.content,
            "createdAt": datetime.now(tz=timezone.utc).isoformat(),
        }

        # 添加评论
        collection.update_one({"id": case_id}, {"$push": {"comments": comment}})

        return {"success": True, "message": "评论添加成功", "comment": comment}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"添加评论失败: {str(e)}")


@app.post("/api/cases/{case_id}/like")
async def toggle_like(case_id: str):
    """
    点赞/取消点赞教学案例

    Args:
        case_id: 案例 ID
    """
    try:
        # 检查 MongoDB 连接
        if mongo_conn.client is None or mongo_conn.cases_collection is None:
            raise HTTPException(status_code=503, detail="数据库连接失败，请稍后重试")

        # 获取 MongoDB 集合
        collection = mongo_conn.cases_collection

        # 检查案例是否存在
        case = collection.find_one({"id": case_id})
        if not case:
            raise HTTPException(status_code=404, detail="教学案例不存在")

        # 简单实现：每次调用增加一个点赞（实际应用中应该检查用户是否已点赞）
        collection.update_one({"id": case_id}, {"$inc": {"likes": 1}})

        return {"success": True, "message": "点赞成功"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"点赞失败: {str(e)}")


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


# ── 静态文件挂载（演示模式：前端 build 产物）───────────────────────
_static_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
if os.path.isdir(_static_dir):
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=_static_dir, html=True), name="static")


if __name__ == "__main__":
    import uvicorn

    port = get_server_port()
    uvicorn.run(app, host="0.0.0.0", port=port)
