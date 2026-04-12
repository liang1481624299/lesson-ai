# Backend Production Notes

## 1Panel stack shape

- The `1Panel` application stack should include `nginx` and `backend` only.
- `Neo4j` stays outside this compose file and is injected through environment variables.

## Runtime environment

- Runtime defaults live in [`../.env.example`](../.env.example).
- Real secrets must come from `1Panel` environment variables or GitHub Secrets.
- `deploy/compose/docker-compose.prod.yml` expects `BACKEND_IMAGE` to point at a published backend image.

## CI/CD strategy

- Image registry: `GHCR`
- Default image repository: `ghcr.io/<github-owner>/ges-backend`
- Tag rules:
  - `sha-<commit-sha>` for immutable releases
  - `<branch-name>` for branch tracking
  - `latest` on the default branch only
- GitHub Actions does not build on the server. It pushes the image first, then updates the same compose path that `1Panel` uses.

## First-time 1Panel setup

1. Put this repository's deployment files on the server, for example under `/opt/1panel/stacks/backend`.
2. Copy `.env.example` to `.env` in that directory and fill in real runtime values.
3. In `1Panel`, create the backend stack by pointing at `deploy/compose/docker-compose.prod.yml` in that server directory.
4. Keep the actual runtime env file on the server. GitHub Actions should only update `BACKEND_IMAGE` in that file.

## GitHub Actions variables

- Repository variables:
  - `IMAGE_NAME` optional, defaults to `ges-backend`
  - `ONEPANEL_DEPLOY_PATH`
  - `ONEPANEL_SSH_PORT` optional, defaults to `22`
  - `ONEPANEL_COMPOSE_FILE` optional, defaults to `deploy/compose/docker-compose.prod.yml`
  - `ONEPANEL_ENV_FILE` optional, defaults to `.env`
  - `ONEPANEL_COMPOSE_PROJECT_NAME` optional
- Repository secrets:
  - `ONEPANEL_SSH_HOST`
  - `ONEPANEL_SSH_USER`
  - `ONEPANEL_SSH_KEY`
  - `GHCR_PULL_USERNAME`
  - `GHCR_PULL_TOKEN`

## Neo4j strategy

- `NEO4J_URI`, `NEO4J_USERNAME`, and `NEO4J_PASSWORD` configure access to the existing external `Neo4j`.
- `NEO4J_REQUIRED=false` keeps first-release readiness non-blocking when `Neo4j` is not on the critical path.
- Set `NEO4J_REQUIRED=true` when production traffic must not be accepted until `Neo4j` connectivity is verified.

## Chroma strategy

- `CHROMA_PERSIST=false` keeps Chroma in memory and avoids blocking the first production rollout.
- If Chroma belongs to production scope, set `CHROMA_PERSIST=true` and persist it under `/data/chroma`.

## Health endpoints

- `GET /health` is the liveness probe.
- `GET /ready` is the readiness probe. It checks:
  - required environment variables
  - SQLite storage availability
  - `Neo4j` connectivity when `NEO4J_REQUIRED=true`
  - Chroma initialization when `CHROMA_PERSIST=true`
- `GET /api/neo4j/health` provides an on-demand Neo4j smoke test without blocking startup.
