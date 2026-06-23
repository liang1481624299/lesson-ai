# main.py 拆分评估与方案

> **日期**: 2026-06-23 | **状态**: 计划中（赛后执行）  
> **分支**: `plan/deepseek-integration-kg-optimization`

---

## 一、现状分析

### 1.1 文件概览

| 指标 | 数值 |
|------|------|
| 总行数 | 2022 |
| 路由数量 | 37 个 |
| Pydantic Model | 14 个 |
| 内部辅助函数 | 12 个 |
| 数据库单例类 | 3 个（ChromaKGConnection, ChromaResourceConnection, MongoDBConnection） |

### 1.2 当前结构（按行号）

```
L1-30      import 区
L30-55     app 初始化 + get_api_key()
L55-100    auth_manager + Chroma 单例 × 2 + MongoDB 单例
L100-360   readiness 辅助函数（_required_env_status, _neo4j_readiness_status 等）
L360-460   Neo4j CRUD 路由（3 个）
L457-560   根路由 + Chat + Health + Neo4j/MongoDB Health（5 个）
L560-910   Auth 路由（10 个） + Request Models（4 个）
L910-1300  Chroma 路由（5 个） + Request Models（3 个）+ Resource 路由（2 个）
L1300-1600 Plans 路由（5 个） + Request Models（2 个）
L1600-1930 Cases 路由（7 个） + Request Models（3 个）
L1930-2022 KG 路由（2 个） + Request Model（1 个） + __main__
```

### 1.3 依赖关系图

```
main.py
  ├── imports: lib/kg_query, lib/neo4j_client, lib/runtime_config, lib/user_auth
  ├── globals: app, auth_manager, chroma_kg_conn, chroma_resource_conn, mongo_conn
  ├── 路由之间共享: get_api_key(), auth_manager.validate_session()
  └── 所有 MongoDB 路由共享: mongo_conn 单例
```

---

## 二、拆分评估

### 2.1 拆的收益

| 收益 | 说明 |
|------|------|
| **可维护性** | 每个 router 文件 100-300 行，单人可一次读完 |
| **并行开发** | 多人修改不同路由不会冲突（auth + cases + plans） |
| **测试隔离** | 每个 router 可独立 import 和测试 |
| **代码复用** | session 校验逻辑可抽成 dependency injection |
| **新功能安放** | DeepSeek 集成、资源生成、学习路径有明确的归属文件 |

### 2.2 不拆的风险

| 风险 | 严重度 | 说明 |
|------|--------|------|
| **单文件冲突** | 中 | 多人同时改 main.py 容易 git conflict |
| **认知负荷** | 高 | 2000 行单文件，新人无法快速定位 |
| **import 膨胀** | 中 | 所有 import 都在一个文件，部分路由不需要 ZhipuAI |
| **测试复杂** | 中 | mock 范围大，一个 fixture 要覆盖所有依赖 |

### 2.3 结论

**建议拆**，但采用**渐进式拆分**而非一次性大重构。理由：

1. 当前 37 个路由已超过单文件合理上限（通常 15-20 个）
2. 赛后 DeepSeek 集成、学习路径、资源生成等新功能还会继续增长
3. FastAPI 的 `APIRouter` 机制天然支持增量拆分，**不需要改任何路由路径**

---

## 三、拆分方案

### 3.1 目标结构

```
backend/
├── main.py                    # 缩减至 ~80 行：app 初始化 + include_router + mount static
├── deps.py                    # 新建：共享依赖（get_api_key, get_session, get_mongo 等）
├── models.py                  # 新建：所有 Pydantic Request/Response Model
├── routers/                   # 新建目录
│   ├── __init__.py
│   ├── health.py              # GET /, /health, /ready, /api/neo4j/health, /api/mongodb/health
│   ├── auth.py                # /api/auth/* （10 个路由）
│   ├── chat.py                # POST /api/chat
│   ├── kg.py                  # /api/kg/* （2 个路由）
│   ├── plans.py               # /api/plans/* （5 个路由）
│   ├── cases.py               # /api/cases/* （7 个路由）
│   ├── chroma.py              # /api/chroma/* （5 个路由）
│   ├── neo4j.py               # /api/neo4j/* （3 个路由）
│   └── resource.py            # /api/resource/* （2 个路由）
├── lib/                       # 不动
│   ├── kg_query.py
│   ├── neo4j_client.py
│   ├── runtime_config.py
│   └── user_auth.py
├── tests/                     # 不动，后续按 router 对应测试文件
└── ...
```

### 3.2 各文件内容规划

#### `main.py` — 瘦身至 ~80 行

```python
"""
FastAPI 后端服务 — 应用入口
"""
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

load_dotenv()

app = FastAPI(title="GES 跨学科备课与案例交流系统", version="1.0.0")

# ── 注册路由 ──
from routers import auth, cases, chat, chroma, health, kg, neo4j, plans, resource  # noqa: E402

app.include_router(health.router)
app.include_router(auth.router, prefix="/api/auth", tags=["认证"])
app.include_router(chat.router, prefix="/api", tags=["AI 聊天"])
app.include_router(kg.router, prefix="/api/kg", tags=["知识图谱"])
app.include_router(plans.router, prefix="/api", tags=["备课方案"])
app.include_router(cases.router, prefix="/api", tags=["教学案例"])
app.include_router(chroma.router, prefix="/api/chroma", tags=["向量数据库"])
app.include_router(neo4j.router, prefix="/api/neo4j", tags=["图数据库"])
app.include_router(resource.router, prefix="/api/resource", tags=["资源查询"])

# ── 静态文件（演示模式）──
import os
if os.path.isdir("static"):
    app.mount("/", StaticFiles(directory="static", html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    from lib.runtime_config import get_server_port
    uvicorn.run(app, host="0.0.0.0", port=get_server_port())
```

#### `deps.py` — 共享依赖 (~60 行)

```python
"""FastAPI 依赖注入：session 校验、数据库连接、API Key 获取"""
from os import getenv
from fastapi import HTTPException, Query
from lib.user_auth import UserAuthManager
from lib.runtime_config import get_user_auth_db_path

# ── 全局单例 ──
auth_manager = UserAuthManager(get_user_auth_db_path())

# ── Chroma 连接 ──
from main import chroma_kg_conn, chroma_resource_conn, mongo_conn  # 延迟 import 避免循环

def get_api_key() -> str:
    api_key = getenv("ZHIPUAI_API_KEY")
    if not api_key:
        raise ValueError("未配置 ZHIPUAI_API_KEY 环境变量")
    return api_key

def require_session(session_id: str = Query(None)) -> dict:
    """FastAPI Dependency：验证 session，返回 session_info"""
    if not session_id:
        raise HTTPException(status_code=401, detail="未登录")
    info = auth_manager.validate_session(session_id)
    if not info["valid"]:
        raise HTTPException(status_code=401, detail="session 已过期或无效")
    return info

def require_admin(session_info: dict = require_session) -> dict:
    """FastAPI Dependency：验证管理员身份"""
    user = auth_manager.get_user_info(session_info["user_id"])
    if not user["success"] or not user["user"]["is_admin"]:
        raise HTTPException(status_code=403, detail="只有管理员可操作")
    return session_info
```

#### `routers/auth.py` — 认证路由 (~250 行)

```python
"""用户认证路由：注册、登录、session、密码、管理员"""
from fastapi import APIRouter, Depends
from deps import auth_manager, require_session, require_admin
from models import RegisterRequest, LoginRequest, UpdatePasswordRequest, ...

router = APIRouter()

@router.post("/register")
async def register(request: RegisterRequest):
    ...

@router.post("/login")
async def login(request: LoginRequest):
    ...

# ... 其余 8 个路由
```

#### `routers/chat.py` — AI 聊天 (~60 行)

```python
"""AI 聊天路由：流式 + 同步"""
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from deps import get_api_key
from models import ChatRequest

router = APIRouter()

@router.post("/chat")
async def chat(request: ChatRequest):
    ...
```

#### 其他 router 文件类似，每个 60-300 行不等

### 3.3 共享依赖处理

当前 main.py 中多处重复的 session 校验逻辑：

```python
# 当前模式（每个路由都写一遍）：
if not session_id:
    raise HTTPException(status_code=401, detail="未登录")
session_info = auth_manager.validate_session(session_id)
if not session_info["valid"]:
    raise HTTPException(status_code=401, detail="session 已过期或无效")
```

拆分后改为 FastAPI Dependency Injection：

```python
# 新模式（一行搞定）：
@router.get("/plans")
async def get_plans(session_info: dict = Depends(require_session)):
    user_id = session_info["user_id"]
    ...
```

**影响**：消除 ~15 处重复代码，每处节省 5 行。

### 3.4 Pydantic Model 集中管理

当前 14 个 Request Model 分散在各路由附近。拆分后集中到 `models.py`：

```python
# models.py
from pydantic import BaseModel

class ChatRequest(BaseModel):
    message: str
    model: str = "glm-4"
    stream: bool = True

class RegisterRequest(BaseModel):
    username: str
    password: str
    nickname: str = None

class LoginRequest(BaseModel):
    username: str
    password: str

# ... 其余 11 个 Model
```

---

## 四、拆分执行计划

### 4.1 渐进式步骤（共 4 步，每步可独立验证）

```
Step 1: 创建 deps.py + models.py（不改路由）
   ↓ 验证：uv run pytest tests/ 全绿
Step 2: 拆 health.py + chat.py（最简单的 2 个）
   ↓ 验证：GET /health, POST /api/chat 正常
Step 3: 拆 auth.py + plans.py + cases.py（核心业务）
   ↓ 验证：前端登录 + 备课 + 案例正常
Step 4: 拆 kg.py + chroma.py + neo4j.py + resource.py（收尾）
   ↓ 验证：全链路测试通过
```

### 4.2 每步验证清单

| 验证项 | 命令 |
|--------|------|
| 路由路径不变 | `curl http://localhost:8000/docs` 检查 OpenAPI |
| 前端无感知 | 浏览器操作全流程（登录→备课→保存→查看） |
| 测试全绿 | `uv run pytest tests/ -v` |
| 无新增 lint 错误 | `uv run ruff check .` |

### 4.3 风险与回滚

| 风险 | 缓解 |
|------|------|
| circular import | `deps.py` 延迟 import Chroma/MongoDB 单例 |
| 路由路径变化 | `APIRouter` 的 prefix 保证路径不变 |
| 全局状态丢失 | 单例类保留在 main.py，router 通过 deps.py 引用 |
| 拆分中途出错 | 每步独立 commit，可随时 revert 到上一步 |

---

## 五、拆分后文件大小预估

| 文件 | 预估行数 | 路由数 |
|------|---------|--------|
| `main.py` | ~80 | 0 |
| `deps.py` | ~60 | 0 |
| `models.py` | ~120 | 0 |
| `routers/health.py` | ~80 | 5 |
| `routers/auth.py` | ~250 | 10 |
| `routers/chat.py` | ~60 | 1 |
| `routers/kg.py` | ~60 | 2 |
| `routers/plans.py` | ~200 | 5 |
| `routers/cases.py` | ~250 | 7 |
| `routers/chroma.py` | ~150 | 5 |
| `routers/neo4j.py` | ~100 | 3 |
| `routers/resource.py` | ~200 | 2 |
| **合计** | **~1610** | **37** |

> 总行数比原来少 ~400 行，主要来自消除重复的 session 校验代码。

---

## 六、与测试工具链的关系

拆分后测试结构自然对齐：

```
tests/
├── test_auth_routes.py      → routers/auth.py
├── test_chat.py             → routers/chat.py
├── test_kg_routes.py        → routers/kg.py
├── test_plans.py            → routers/plans.py
├── test_cases.py            → routers/cases.py
├── test_chroma_routes.py    → routers/chroma.py
├── test_neo4j_routes.py     → routers/neo4j.py
├── test_resource.py         → routers/resource.py
└── test_health.py           → routers/health.py
```

**建议执行顺序**：先补齐测试（有安全网），再拆分（有回归验证）。

---

## 七、决策记录

| 决策 | 理由 |
|------|------|
| 用 `APIRouter` 而非 Blueprint | FastAPI 原生方案，零额外依赖 |
| 保留 main.py 做入口 | 不改 Dockerfile、不改启动命令 |
| 单例保留在 main.py | Chroma/MongoDB 初始化与 app 生命周期绑定 |
| session 校验抽成 DI | 消除 15 处重复代码，统一错误格式 |
| 渐进式而非一次性 | 每步可验证，风险可控 |
| 赛后执行 | 比赛截止日（6/28）前不做大规模重构 |
