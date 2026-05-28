# 1Panel Stack Operating Guide

This server hosts the GES education intelligence application. Do not start services from random compose files.

## Active Stacks

| Stack | Path | Compose file | Env file | Purpose |
| --- | --- | --- | --- | --- |
| Frontend | `/opt/1panel/stacks/frontend` | `deploy/compose/docker-compose.prod.yml` | `/opt/1panel/stacks/env/frontend.env` | Nginx static frontend and `/api` proxy |
| Backend | `/opt/1panel/stacks/backend` | `deploy/compose/docker-compose.prod.yml` | `/opt/1panel/stacks/env/backend.env` | FastAPI backend |
| MongoDB | managed by 1Panel compose | 1Panel app compose | 1Panel app env | Persistent MongoDB |
| Neo4j | managed by 1Panel compose | 1Panel app compose | 1Panel app env | Persistent Neo4j |

## Required Docker Network

```bash
docker network create ges-runtime 2>/dev/null || true
```

Frontend and backend must both join `ges-runtime`. Backend must expose alias `backend`.

## Allowed Operations

Backend:

```bash
cd /opt/1panel/stacks/backend
docker compose -p ges-backend --env-file /opt/1panel/stacks/env/backend.env \
  -f deploy/compose/docker-compose.prod.yml up -d backend
```

Frontend:

```bash
cd /opt/1panel/stacks/frontend
docker compose -p ges-frontend --env-file /opt/1panel/stacks/env/frontend.env \
  -f deploy/compose/docker-compose.prod.yml up -d frontend
```

## Do Not Use

- `/opt/1panel/stacks/backend/docker-compose.yml`
- Any compose file under `backend_legacy_*`
- `docker compose down -v` unless data deletion was explicitly approved

## Health Checks

```bash
curl -sS http://127.0.0.1:8000/health
curl -sS http://127.0.0.1:8000/ready
curl -I http://127.0.0.1:8080/
curl -sS http://127.0.0.1:8080/api/mongodb/health
curl -sS http://127.0.0.1:8080/api/neo4j/health
```
