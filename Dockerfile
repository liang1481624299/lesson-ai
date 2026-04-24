ARG PYTHON_VERSION=3.12

FROM python:${PYTHON_VERSION}-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN pip install \
    --no-cache-dir \
    --retries 5 \
    --timeout 120 \
    --index-url https://pypi.tuna.tsinghua.edu.cn/simple \
    "uv==0.8.15"

WORKDIR /app

COPY pyproject.toml uv.lock ./

# 仅同步锁定的生产依赖，运行时代码直接从工作目录加载。
RUN uv sync --frozen --no-dev --no-install-project

FROM python:${PYTHON_VERSION}-slim AS production

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends gosu libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 appuser \
    && useradd --system --uid 10001 --gid appuser --home-dir /app --create-home --shell /usr/sbin/nologin appuser

COPY --from=builder /app/.venv /app/.venv
COPY main.py ./main.py
COPY lib ./lib

RUN mkdir -p /data \
    && chown -R appuser:appuser /app /data \
    && printf '%s\n' \
        '#!/bin/sh' \
        'set -eu' \
        '' \
        'if [ "$(id -u)" = "0" ]; then' \
        '  mkdir -p /data' \
        '  chown -R appuser:appuser /data' \
        '  exec gosu appuser "$@"' \
        'fi' \
        '' \
        'exec "$@"' \
        > /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import os, urllib.request; port = os.getenv('SERVER_PORT', '8000'); urllib.request.urlopen(f'http://127.0.0.1:{port}/ready')"]

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
