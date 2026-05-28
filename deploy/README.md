# Frontend Production Notes

## 1Panel stack shape

- The frontend stack is a dedicated Nginx container built from this repository.
- The container serves static assets and proxies `/api/*` to the backend upstream configured by `BACKEND_UPSTREAM`.

## Runtime environment

- Runtime defaults live in [`../.env.example`](../.env.example).
- `deploy/compose/docker-compose.prod.yml` expects `FRONTEND_IMAGE` and `BACKEND_UPSTREAM`.
- Real runtime values should stay on the server or in GitHub Secrets, not in the repository.
- Production runtime values should live outside the repository at `/opt/1panel/stacks/env/frontend.env`.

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

- Image registry: `GHCR`
- Default image repository: `ghcr.io/<github-owner>/ges-frontend`
- Tag rules:
  - `sha-<commit-sha>` for immutable releases
  - `<branch-name>` for branch tracking
  - `latest` on the default branch only
- GitHub Actions pushes the image first, then updates the same compose path that `1Panel` uses.

## First-time 1Panel setup

1. Put this repository's deployment files on the server, for example under `/opt/1panel/stacks/frontend`.
2. Copy `.env.example` to `/opt/1panel/stacks/env/frontend.env`.
3. Fill in at least `FRONTEND_IMAGE`, `FRONTEND_PORT`, and `BACKEND_UPSTREAM`.
4. In `1Panel`, create the frontend stack by pointing at `deploy/compose/docker-compose.prod.yml` in that server directory.

## GitHub Actions variables

- Repository variables:
  - `IMAGE_NAME` optional, defaults to `ges-frontend`
  - `ONEPANEL_DEPLOY_PATH`
  - `ONEPANEL_SSH_PORT` optional, defaults to `22`
  - `ONEPANEL_COMPOSE_FILE` optional, defaults to `deploy/compose/docker-compose.prod.yml`
  - `ONEPANEL_ENV_FILE` optional, defaults to `/opt/1panel/stacks/env/frontend.env`; custom values must be absolute paths outside the repository
  - `ONEPANEL_COMPOSE_PROJECT_NAME` optional
- Repository secrets:
  - `ONEPANEL_SSH_HOST`
  - `ONEPANEL_SSH_USER`
  - `ONEPANEL_SSH_KEY`
  - `GHCR_PULL_USERNAME`
  - `GHCR_PULL_TOKEN`
