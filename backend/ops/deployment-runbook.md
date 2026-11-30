# GES-education-intelligence 运维开发文档

本文档面向 GES 项目前端、后端开发人员和运维协作人员，说明代码从 GitHub 仓库提交到服务器生产容器的部署链路，以及服务器上查看状态、排查问题、手动恢复服务的常用命令。

> 安全原则：不要把 `/opt/1panel/stacks/env/*.env` 的真实内容提交到 GitHub，也不要在聊天、工单、日志截图中输出密钥值。执行 `docker compose config` 时优先使用 `--no-interpolate`，避免展开 env 密钥。

## 1. 项目仓库

| 模块 | 本地开发目录 | GitHub 仓库 | 主分支 |
| --- | --- | --- | --- |
| 后端 | `backend` | `git@github.com:GES-education-intelligence/backend.git` | `master` |
| 前端 | `app2` | `git@github.com:GES-education-intelligence/app2.git` | `master` |

当前服务器上 `/opt/1panel/stacks/backend` 是后端 git checkout；`/opt/1panel/stacks/frontend` 当前主要保存前端部署文件，不一定是完整前端源码 checkout。

## 2. 服务器部署信息

| 模块 | 服务器目录 | Compose 文件 | Env 文件 | Compose project | 容器名 |
| --- | --- | --- | --- | --- | --- |
| 后端 | `/opt/1panel/stacks/backend` | `deploy/compose/docker-compose.prod.yml` | `/opt/1panel/stacks/env/backend.env` | `ges-backend` | `ges-backend-backend-1` |
| 前端 | `/opt/1panel/stacks/frontend` | `deploy/compose/docker-compose.prod.yml` | `/opt/1panel/stacks/env/frontend.env` | `ges-frontend` | `ges-frontend-frontend-1` |
| MongoDB | `/opt/1panel/stacks/backend/ops/mongodb` | `docker-compose.yml` | 无独立 env | `compose` | `compose-mongodb-1` |
| OpenResty | `/opt/1panel/apps/openresty/openresty` | 1Panel OpenResty 配置 | 1Panel 管理 | 1Panel 应用 | `1Panel-openresty-XES1` |
| Neo4j | `/opt/1panel/apps/neo4j/neo4j` | 1Panel Neo4j 配置 | 1Panel 管理 | 1Panel 应用 | `1Panel-neo4j-Jkan` |

生产共享网络：

```bash
docker network create ges-runtime 2>/dev/null || true
```

网络别名约定：

| 服务 | 网络 | 必须别名 | 用途 |
| --- | --- | --- | --- |
| 后端 | `ges-runtime` | `backend` | 前端 Nginx 通过 `http://backend:8000` 访问后端 |
| MongoDB | `ges-runtime` | `mongodb` | 后端通过 `mongodb://mongodb:27017` 访问 MongoDB |
| MongoDB | `compose_default` | `mongodb` | 保留原 MongoDB compose 网络兼容性 |

## 3. 访问链路

页面访问：

```text
浏览器
  -> http://120.79.130.169/
  -> 1Panel OpenResty
  -> proxy_pass http://127.0.0.1:8080
  -> 前端 Nginx 容器 ges-frontend-frontend-1
  -> 静态页面
```

API 访问：

```text
浏览器 /api/*
  -> OpenResty
  -> 前端 Nginx
  -> BACKEND_UPSTREAM=http://backend:8000
  -> Docker network ges-runtime
  -> 后端 FastAPI 容器 ges-backend-backend-1
```

后端依赖访问：

```text
后端 FastAPI
  -> MongoDB: mongodb://mongodb:27017, network ges-runtime
  -> Neo4j: NEO4J_URI, 当前生产指向 bolt://<neo4j-host>:7687
  -> Chroma KG: /data/chroma_kg_db
  -> Chroma 资源库: /data/chroma_excel_db
  -> SQLite 用户库: /data/user_auth.db
```

端口：

| 端口 | 说明 |
| --- | --- |
| `80` | 公网 HTTP 入口，由 OpenResty 监听 |
| `8080` | 前端容器映射到宿主机的端口，开发排查可访问，生产浏览器建议走 80 |
| `8000` | 后端 API 端口，只绑定宿主机 `127.0.0.1` |
| `7474` / `7687` | Neo4j HTTP / Bolt 端口 |

当前文档只按 HTTP 入口说明。HTTPS、域名、证书由 1Panel/OpenResty 另行配置；不要在未确认域名和证书来源前随意修改 443 配置。

## 4. 自动部署方式

### 4.1 后端

后端 workflow：

```text
backend/.github/workflows/ci-cd.yml
```

发布规则：

- PR：只跑检查，不部署。
- push 到 `master`：自动部署。
- 手动触发 workflow 且分支是 `master`：自动部署。

部署方式：

1. GitHub Actions SSH 到服务器。
2. 更新 `/opt/1panel/stacks/backend` 代码。
3. 确认 `/opt/1panel/stacks/env/backend.env` 存在。
4. 创建/确认 `ges-runtime` 网络。
5. 在服务器本机构建后端镜像。
6. 用 `deploy/compose/docker-compose.prod.yml` 启动后端容器。

生产后端 compose 必须保证：

```yaml
CHROMA_PERSIST_DIR: "/data/chroma_kg_db"
CHROMA_RESOURCE_PERSIST_DIR: "/data/chroma_excel_db"
MONGODB_URI: "${MONGODB_URI:-mongodb://mongodb:27017}"
```

不要让生产 KG Chroma 指向相对路径，例如 `./chroma_kg_db`，否则会使用镜像内 `/app/chroma_kg_db`，容器重建后可能为空或与生产数据不一致。

### 4.2 前端

前端 workflow：

```text
app2/.github/workflows/ci-cd.yml
```

发布规则：

- PR：只跑检查，不推镜像，不部署。
- push 到 `master`：构建镜像，推送到 GHCR，然后部署。
- 手动触发 workflow 且分支是 `master`：构建并部署。

默认前端镜像：

```text
ghcr.io/ges-education-intelligence/ges-frontend
```

部署方式：

1. GitHub Actions 构建前端镜像。
2. 推送到 GHCR。
3. SSH 到服务器。
4. 更新 `/opt/1panel/stacks/env/frontend.env` 里的 `FRONTEND_IMAGE`。
5. 服务器拉取镜像并启动前端容器。

使用 `sha-<commit-sha>` 镜像 tag 作为回滚依据。

前端生产代码建议使用相对路径 `/api/...` 请求后端，不要硬编码 `http://120.79.130.169:8080/api/...`。公网入口应统一走 `http://120.79.130.169/api/...`，由 OpenResty 转发到前端，再由前端 Nginx 转发到后端。

## 5. 关键环境变量

后端 env 文件：

```text
/opt/1panel/stacks/env/backend.env
```

常用变量示例：

```text
SERVER_PORT=8000
ZHIPUAI_API_KEY=<真实密钥>
NEO4J_URI=bolt://<neo4j-host>:7687
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=<真实密码>
NEO4J_REQUIRED=false
USER_AUTH_DB_PATH=/data/user_auth.db
SESSION_TTL_HOURS=168
CHROMA_PERSIST=true
CHROMA_PERSIST_DIR=/data/chroma_kg_db
CHROMA_RESOURCE_PERSIST_DIR=/data/chroma_excel_db
MONGODB_URI=mongodb://mongodb:27017
MONGODB_DB=prep_system
BACKEND_IMAGE=ges-backend:local
```

Embedding 相关注意事项：

```text
SILICONFLOW_API_KEY=<可选>
SILICONFLOW_MODEL=Qwen/Qwen3-Embedding-4B
ZHIPUAI_API_KEY=<真实密钥>
```

KG Chroma 集合的构建模型必须和运行时查询模型一致。当前生产运行时没有配置 `SILICONFLOW_API_KEY` 时会回退到智谱 `embedding-3`，向量维度为 2048。因此当前 `/data/chroma_kg_db/knowledge_graph` 已使用智谱 `embedding-3` 重建。

如果后续切换到 SiliconFlow 或其他 embedding 模型，必须同步重建 `knowledge_graph` 集合，否则会出现类似错误：

```text
Collection expecting embedding with dimension of 2560, got 2048
```

前端 env 文件：

```text
/opt/1panel/stacks/env/frontend.env
```

常用变量：

```text
FRONTEND_IMAGE=ghcr.io/ges-education-intelligence/ges-frontend:sha-<commit-sha>
FRONTEND_PORT=8080
BACKEND_UPSTREAM=http://backend:8000
```

## 6. MongoDB 运维

MongoDB 由以下 compose 文件显式管理：

```text
/opt/1panel/stacks/backend/ops/mongodb/docker-compose.yml
```

这个 compose 复用现有数据卷，不会创建空库：

```text
mongo_data -> /data/db
157202f91ceeeb73076198d9de7787e28de6d70ebb7a73392ca659bb059f72b0 -> /data/configdb
```

查看状态：

```bash
cd /opt/1panel/stacks/backend/ops/mongodb

docker compose -p compose -f docker-compose.yml ps
docker inspect compose-mongodb-1 --format 'Name={{.Name}} Networks={{range $name,$net := .NetworkSettings.Networks}}{{$name}} aliases={{$net.Aliases}} ip={{$net.IPAddress}} {{end}}'
```

启动或修复网络：

```bash
cd /opt/1panel/stacks/backend/ops/mongodb

docker compose -p compose -f docker-compose.yml up -d mongodb
```

验证后端到 MongoDB：

```bash
curl -sS http://127.0.0.1:8000/api/mongodb/health
curl -sS http://127.0.0.1/api/mongodb/health
```

如果后端日志出现：

```text
mongodb:27017: [Errno -2] Name or service not known
```

优先检查：

```bash
docker network inspect ges-runtime
docker exec ges-backend-backend-1 sh -c 'getent hosts mongodb'
docker inspect compose-mongodb-1 --format '{{range $name,$net := .NetworkSettings.Networks}}{{$name}} aliases={{$net.Aliases}} {{end}}'
```

正常情况下，MongoDB 必须同时在 `compose_default` 和 `ges-runtime` 中，并且在 `ges-runtime` 中有 `mongodb` alias。

## 7. Chroma / 知识图谱运维

后端有两个 Chroma 数据目录：

| 路径 | 用途 | 必要集合 |
| --- | --- | --- |
| `/data/chroma_kg_db` | 知识图谱语义检索 | `knowledge_graph` |
| `/data/chroma_excel_db` | 资源查询/备课资源 | `car_course`, `teaching_designs` |

查看容器内集合：

```bash
docker exec ges-backend-backend-1 sh -c 'python - <<'"'"'PY'"'"'
import chromadb
for path in ["/data/chroma_kg_db", "/data/chroma_excel_db"]:
    client = chromadb.PersistentClient(path=path)
    print(path, [c.name for c in client.list_collections()])
PY'
```

验证 KG 查询：

```bash
curl -sS -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1:8000/api/kg/query \
  -d '{"queries":["智能小车"],"n_results":5}'

curl -sS -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1/api/kg/query \
  -d '{"queries":["智能小车"],"n_results":5}'
```

常见错误：

```text
Collection [knowledge_graph] does not exist
```

含义：后端运行时使用的 `CHROMA_PERSIST_DIR` 目录里没有 KG 集合。检查 `docker logs ges-backend-backend-1` 中的 Chroma 路径，生产应为：

```text
/data/chroma_kg_db
```

常见错误：

```text
Collection expecting embedding with dimension of 2560, got 2048
```

含义：KG 集合构建时使用的 embedding 模型与运行时查询模型不一致。当前生产已用智谱 `embedding-3` 重建，维度为 2048。

当前最近一次 KG Chroma 备份：

```text
/data/chroma_kg_db.bak.20260528-122427
```

当前最近一次重建结果：

```text
records=1903
model=embedding-3
embedding_dim=2048
done count=1903
```

如果后续要重建 KG Chroma，必须先备份目录，再使用与运行时一致的 embedding 模型生成索引。不要在未备份的情况下删除 `/data/chroma_kg_db`。

## 8. 手动发布命令

> 优先使用 GitHub Actions 自动部署。下面命令只用于紧急处理或排查。

### 8.1 后端手动发布

```bash
cd /opt/1panel/stacks/backend

git fetch --prune origin master
git checkout master
git reset --hard origin/master

docker network create ges-runtime 2>/dev/null || true

docker compose \
  --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-backend \
  build backend

docker compose \
  --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-backend \
  up -d backend
```

### 8.2 前端手动发布

先确认 `/opt/1panel/stacks/env/frontend.env` 里的 `FRONTEND_IMAGE` 已经指向要发布的镜像。

```bash
cd /opt/1panel/stacks/frontend

docker network create ges-runtime 2>/dev/null || true

docker compose \
  --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-frontend \
  pull frontend

docker compose \
  --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-frontend \
  up -d frontend
```

## 9. 回滚方式

### 9.1 后端回滚

后端回滚到指定提交后重新构建：

```bash
cd /opt/1panel/stacks/backend

git log --oneline -n 10
git reset --hard <commit-sha>

docker compose \
  --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-backend \
  build backend

docker compose \
  --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-backend \
  up -d backend
```

回滚后需要在 GitHub 仓库中补 revert 或修复提交，否则下一次自动部署可能再次覆盖生产。

### 9.2 前端回滚

修改：

```text
/opt/1panel/stacks/env/frontend.env
```

把 `FRONTEND_IMAGE` 改为上一个可用镜像：

```text
FRONTEND_IMAGE=ghcr.io/ges-education-intelligence/ges-frontend:sha-<previous-commit-sha>
```

然后执行：

```bash
cd /opt/1panel/stacks/frontend

docker compose \
  --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-frontend \
  pull frontend

docker compose \
  --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-frontend \
  up -d frontend
```

## 10. 常用查看命令

查看容器：

```bash
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
```

查看后端状态：

```bash
cd /opt/1panel/stacks/backend

docker compose \
  --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-backend \
  ps
```

查看前端状态：

```bash
cd /opt/1panel/stacks/frontend

docker compose \
  --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-frontend \
  ps
```

查看 MongoDB 状态：

```bash
cd /opt/1panel/stacks/backend/ops/mongodb

docker compose -p compose -f docker-compose.yml ps
```

查看日志：

```bash
docker logs --tail=100 ges-backend-backend-1
docker logs --tail=100 ges-frontend-frontend-1
docker logs --tail=100 1Panel-openresty-XES1
docker logs --tail=100 compose-mongodb-1
docker logs --tail=100 1Panel-neo4j-Jkan
```

持续看日志：

```bash
docker logs -f --tail=100 ges-backend-backend-1
docker logs -f --tail=100 ges-frontend-frontend-1
docker logs -f --tail=100 compose-mongodb-1
```

查看网络：

```bash
docker network inspect ges-runtime
```

校验 compose，避免输出 env 实值：

```bash
cd /opt/1panel/stacks/backend
docker compose \
  --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-backend \
  config --no-interpolate

cd /opt/1panel/stacks/frontend
docker compose \
  --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml \
  -p ges-frontend \
  config --no-interpolate

cd /opt/1panel/stacks/backend/ops/mongodb
docker compose -p compose -f docker-compose.yml config --no-interpolate
```

## 11. 健康检查

后端：

```bash
curl -sS http://127.0.0.1:8000/health
curl -sS http://127.0.0.1:8000/ready
```

前端：

```bash
curl -I http://127.0.0.1:8080/
```

通过前端检查 API：

```bash
curl -sS http://127.0.0.1:8080/api/mongodb/health
curl -sS http://127.0.0.1:8080/api/neo4j/health
```

通过 OpenResty 检查：

```bash
curl -I http://127.0.0.1/
curl -I http://120.79.130.169/
curl -sS http://127.0.0.1/api/mongodb/health
curl -sS http://127.0.0.1/api/neo4j/health
```

知识图谱检查：

```bash
curl -sS -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1:8000/api/kg/query \
  -d '{"queries":["智能小车"],"n_results":5}'

curl -sS -H 'Content-Type: application/json' \
  -X POST http://120.79.130.169:8080/api/kg/query \
  -d '{"queries":["智能小车"],"n_results":5}'
```

接口含义：

| 接口 | 说明 |
| --- | --- |
| `/health` | 后端进程是否存活 |
| `/ready` | 后端依赖是否就绪 |
| `/api/mongodb/health` | MongoDB 连接检查 |
| `/api/neo4j/health` | Neo4j 连接检查 |
| `/api/kg/query` | 知识图谱 Chroma + Neo4j 查询检查 |

## 12. 开发调试

### 12.1 本地后端

进入后端目录：

```bash
cd backend
```

安装依赖：

```bash
uv sync
```

运行测试：

```bash
uv run python -m unittest discover -s tests -p "test_*.py" -v
```

启动服务：

```bash
uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

本地检查：

```bash
curl -sS http://127.0.0.1:8000/health
curl -sS http://127.0.0.1:8000/ready
```

### 12.2 本地前端

进入前端目录：

```bash
cd app2
```

安装依赖：

```bash
npm ci
```

启动开发服务：

```bash
npm run dev
```

常用检查：

```bash
npm run lint
npm run typecheck
npm run build
```

前端代码里 API 应优先使用相对路径 `/api/...`，生产环境由前端 Nginx 转发到后端。

## 13. 常见问题

### 13.1 页面打不开

先看：

```bash
curl -I http://127.0.0.1:8080/
curl -I http://127.0.0.1/
docker logs --tail=100 ges-frontend-frontend-1
docker logs --tail=100 1Panel-openresty-XES1
```

判断：

- `127.0.0.1:8080` 不通：优先查前端容器。
- `127.0.0.1:8080` 通，但 `127.0.0.1` 不通：优先查 OpenResty。
- 公网 80 不通但本机 80 通：检查云安全组、防火墙、域名解析或运营商策略。

### 13.2 页面能打开但 API 失败

先看：

```bash
curl -sS http://127.0.0.1:8000/health
curl -sS http://127.0.0.1:8080/api/mongodb/health
curl -sS http://127.0.0.1:8080/api/neo4j/health
docker network inspect ges-runtime
```

重点检查：

- 后端容器是否运行。
- 前端 env 里的 `BACKEND_UPSTREAM` 是否是 `http://backend:8000`。
- 前后端是否都在 `ges-runtime` 网络。
- 后端容器是否有 `backend` 网络别名。

### 13.3 MongoDB 相关接口 500

典型日志：

```text
mongodb:27017: [Errno -2] Name or service not known
```

处理：

```bash
cd /opt/1panel/stacks/backend/ops/mongodb
docker compose -p compose -f docker-compose.yml up -d mongodb

docker exec ges-backend-backend-1 sh -c 'getent hosts mongodb'
curl -sS http://127.0.0.1:8000/api/mongodb/health
```

不要删除 `mongo_data` volume。

### 13.4 知识图谱 `/api/kg/query` 500

典型错误一：

```text
Collection [knowledge_graph] does not exist
```

处理方向：检查后端是否使用 `/data/chroma_kg_db`，并确认集合存在。

典型错误二：

```text
Collection expecting embedding with dimension of 2560, got 2048
```

处理方向：构建 KG Chroma 的 embedding 模型和运行时查询模型不一致。当前生产运行时使用智谱 `embedding-3`，KG Chroma 也应使用同一模型构建。

排查命令：

```bash
docker logs --tail=120 ges-backend-backend-1

docker exec ges-backend-backend-1 sh -c 'python - <<'"'"'PY'"'"'
import chromadb, os
print("CHROMA_PERSIST_DIR=", os.environ.get("CHROMA_PERSIST_DIR"))
client = chromadb.PersistentClient(path=os.environ.get("CHROMA_PERSIST_DIR"))
print([c.name for c in client.list_collections()])
PY'
```

### 13.5 后端启动失败

看日志：

```bash
docker logs --tail=200 ges-backend-backend-1
```

常见原因：

- `ZHIPUAI_API_KEY` 未配置。
- `/opt/1panel/stacks/env/backend.env` 不存在或变量缺失。
- Neo4j、MongoDB 地址不可达。
- `/data` 数据目录权限异常。
- Chroma 路径指向镜像内相对路径或集合不存在。

### 13.6 前端启动失败

看日志：

```bash
docker logs --tail=200 ges-frontend-frontend-1
```

常见原因：

- `FRONTEND_IMAGE` 镜像不存在。
- 服务器无法拉取 GHCR 镜像。
- `BACKEND_UPSTREAM` 未配置。
- `8080` 端口被占用。

## 14. 高风险注意事项

没有明确确认前，不要执行：

```bash
docker compose down -v
docker volume rm <volume-name>
rm -rf /opt/1panel/stacks/env
rm -rf /opt/1panel/apps/openresty/openresty
rm -rf /var/lib/docker/volumes/mongo_data
rm -rf /var/lib/docker/volumes/ges-backend_backend_data
```

不要输出这些文件内容：

```text
/opt/1panel/stacks/env/backend.env
/opt/1panel/stacks/env/frontend.env
```

如果必须修改 OpenResty，先备份，再测试，再 reload：

```bash
TS=$(date +%Y%m%d-%H%M%S)
cp /opt/1panel/apps/openresty/openresty/conf/conf.d/00.default.conf \
  /opt/1panel/apps/openresty/openresty/conf/conf.d/00.default.conf.bak.$TS
cp /opt/1panel/apps/openresty/openresty/conf/conf.d/default.conf \
  /opt/1panel/apps/openresty/openresty/conf/conf.d/default.conf.bak.$TS

docker exec 1Panel-openresty-XES1 nginx -t
docker exec 1Panel-openresty-XES1 nginx -s reload
```

## 15. 发布后检查清单

```bash
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

curl -I http://120.79.130.169/
curl -sS http://127.0.0.1:8000/health
curl -sS http://127.0.0.1:8000/api/mongodb/health
curl -sS http://127.0.0.1:8000/api/neo4j/health
curl -sS -H 'Content-Type: application/json' \
  -X POST http://127.0.0.1:8000/api/kg/query \
  -d '{"queries":["智能小车"],"n_results":5}'
```

预期：

- 后端容器 `healthy`。
- 前端容器 `healthy`。
- MongoDB 容器 `Up`。
- MongoDB health 返回 `success: true`。
- Neo4j health 返回 `success: true`。
- KG query 返回 HTTP 200 且包含 `nodes` / `links`。
