# 多阶段构建 - 最小化镜像体积
FROM python:3.10-slim AS builder

WORKDIR /app

# 安装 uv（更快的包管理器）
RUN pip install --no-cache-dir uv

# 复制依赖文件
COPY pyproject.toml uv.lock ./

# 安装依赖到虚拟环境
RUN uv venv /app/.venv && \
    . /app/.venv/bin/activate && \
    uv pip install --system --no-cache-dir -r pyproject.toml

# 生产阶段 - 使用更小的基础镜像
FROM python:3.12-slim AS production

# 设置工作目录
WORKDIR /app

# 创建非 root 用户（安全性）
RUN groupadd -r appuser && useradd -r -g appuser -d /app -s /sbin/nologin appuser

# 从 builder 阶段复制已安装的包
COPY --from=builder /usr/local/lib/python3.10/site-packages /usr/local/lib/python3.10/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# 复制应用代码
COPY . .

# 预创建运行时数据目录，避免非 root 用户无法写入挂载卷
RUN mkdir -p /data && chown -R appuser:appuser /app /data

# 切换到非 root 用户
USER appuser

# 暴露端口
EXPOSE 8000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1

# 启动命令
CMD ["python", "main.py"]
