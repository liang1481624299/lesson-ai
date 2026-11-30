# Backend Production Notes

## 1Panel stack shape

- The backend `1Panel` application stack should include `backend` only.
- `Neo4j` stays outside this compose file and is injected through environment variables.
- The production stack must point at `deploy/compose/docker-compose.prod.yml`; the root `docker-compose.yml` is a guard file and must not be used for production.

## Runtime environment

- Runtime defaults live in [`../.env.example`](../.env.example).
- Real secrets must come from `1Panel` environment variables or GitHub Secrets.
- `deploy/compose/docker-compose.prod.yml` supports local build by default and tags the result as `ges-backend:local`.
- Optional: set `BACKEND_IMAGE` in `.env` if you want a custom local tag.

Production runtime values must not live in the repository checkout. Use:

```text
/opt/1panel/stacks/env/backend.env
```

`1Panel` and GitHub Actions should set `ONEPANEL_ENV_FILE` to that absolute path. The deploy workflow must not create or overwrite repository `.env`.

## Shared runtime network

Production frontend and backend containers communicate through a shared external Docker network:

```bash
docker network create ges-runtime 2>/dev/null || true
```

The backend service publishes the `backend` network alias. The frontend uses:

```text
BACKEND_UPSTREAM=http://backend:8000
```

## CI/CD strategy

- GitHub Actions deploy job SSHes to the server, updates backend source with `git fetch/reset`, then runs:
  - `docker network create ges-runtime 2>/dev/null || true`
  - `docker compose --env-file /opt/1panel/stacks/env/backend.env -f deploy/compose/docker-compose.prod.yml build backend`
  - `docker compose --env-file /opt/1panel/stacks/env/backend.env -f deploy/compose/docker-compose.prod.yml up -d backend`
- Deployment no longer depends on pulling backend image from `GHCR`/`ACR`.

## First-time 1Panel setup

1. Choose a server directory for backend repository checkout, for example `/opt/1panel/stacks/backend`.
2. Copy `.env.example` to `/opt/1panel/stacks/env/backend.env` and fill in real runtime values.
3. In `1Panel`, create the backend stack by pointing at `deploy/compose/docker-compose.prod.yml` in that repository directory.
4. Keep the runtime env file outside the repository checkout. GitHub Actions will use this file during remote `docker compose build/up`.

## GitHub Actions variables

- Repository variables:
  - `ONEPANEL_DEPLOY_PATH`
  - `ONEPANEL_SSH_PORT` optional, defaults to `22`
  - `ONEPANEL_GIT_BRANCH` optional, defaults to workflow trigger branch (`master` in current deploy condition)
  - `ONEPANEL_COMPOSE_FILE` optional, defaults to `deploy/compose/docker-compose.prod.yml`
  - `ONEPANEL_ENV_FILE` optional, defaults to `/opt/1panel/stacks/env/backend.env`; custom values must be absolute paths outside the repository
  - `ONEPANEL_COMPOSE_PROJECT_NAME` optional
- Repository secrets:
  - `ONEPANEL_SSH_HOST`
  - `ONEPANEL_SSH_USER`
  - `ONEPANEL_SSH_KEY`
  - `ONEPANEL_GIT_TOKEN` optional, used as a temporary HTTPS auth header when the server cannot directly pull the private repository with SSH

## Local build performance notes

- The production Dockerfile only copies runtime files (`main.py` and `lib/`) into the final image layer.
- Python bytecode precompilation is disabled to keep dependency layer digests more stable when dependencies are unchanged.
- Because builds happen on the deployment server, Docker layer cache is reused across releases and usually gets faster after the first build.

## Neo4j strategy

- `NEO4J_URI`, `NEO4J_USERNAME`, and `NEO4J_PASSWORD` configure access to the existing external `Neo4j`.
- `NEO4J_REQUIRED=false` keeps first-release readiness non-blocking when `Neo4j` is not on the critical path.
- Set `NEO4J_REQUIRED=true` when production traffic must not be accepted until `Neo4j` connectivity is verified.

## Chroma strategy

- `CHROMA_PERSIST=false` keeps Chroma in memory and avoids blocking the first production rollout.
- If Chroma belongs to production scope, set `CHROMA_PERSIST=true` and persist it under `/data/chroma`.

## MongoDB strategy

- MongoDB is an external dependency in this stack and is not started by `deploy/compose/docker-compose.prod.yml`.
- Backend receives MongoDB runtime config through:
  - `MONGODB_URI` default `mongodb://mongodb:27017`
  - `MONGODB_DB` default `prep_system`
- If you start MongoDB separately via `docker run`, attach it to the same Docker network as backend and set container alias `mongodb` (or update `MONGODB_URI` to the real reachable address).
- Use `GET /api/mongodb/health` to verify connectivity after deployment.

## Health endpoints

- `GET /health` is the liveness probe.
- `GET /ready` is the readiness probe. It checks:
  - required environment variables
  - SQLite storage availability
  - `Neo4j` connectivity when `NEO4J_REQUIRED=true`
  - Chroma initialization when `CHROMA_PERSIST=true`
- `GET /api/mongodb/health` provides an on-demand MongoDB smoke test without blocking startup.
- `GET /api/neo4j/health` provides an on-demand Neo4j smoke test without blocking startup.
