# Backend Production Notes

## 1Panel stack shape

- The `1Panel` application stack should include `nginx` and `backend` only.
- `Neo4j` stays outside this compose file and is injected through environment variables.

## Runtime environment

- Runtime defaults live in [`../.env.example`](../.env.example).
- Real secrets must come from `1Panel` environment variables or GitHub Secrets.
- `deploy/compose/docker-compose.prod.yml` expects `BACKEND_IMAGE` to point at a published backend image.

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
