import os
from pathlib import Path


def _running_in_container() -> bool:
    return Path("/.dockerenv").exists()


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_int(value: str | None, default: int) -> int:
    if value is None:
        return default
    try:
        return int(value.strip())
    except ValueError:
        return default


def get_server_port() -> int:
    port = _parse_int(os.getenv("SERVER_PORT"), default=8000)
    if 1 <= port <= 65535:
        return port
    return 8000


def get_user_auth_db_path() -> str:
    value = os.getenv("USER_AUTH_DB_PATH")
    if value:
        return value
    if _running_in_container():
        return "/data/user_auth.db"
    return "user_auth.db"


def get_session_ttl_hours() -> int:
    return max(1, _parse_int(os.getenv("SESSION_TTL_HOURS"), default=168))


def is_neo4j_required() -> bool:
    return _parse_bool(os.getenv("NEO4J_REQUIRED"), default=False)


def is_chroma_persistent() -> bool:
    return _parse_bool(os.getenv("CHROMA_PERSIST"), default=False)


def get_chroma_persist_dir() -> str:
    value = os.getenv("CHROMA_PERSIST_DIR")
    if value:
        return value
    if _running_in_container():
        """容器卷持久化路径"""
        return "/data/chroma"
    return "./chroma_excel_db"


def get_chroma_resource_persist_dir() -> str:
    """获取Chroma资源查询数据库的持久化目录"""
    value = os.getenv("CHROMA_RESOURCE_PERSIST_DIR")
    if value:
        return value
    if _running_in_container():
        return "/data/chroma_excel_db"
    return "./chroma_excel_db"


def ensure_directory(path: str) -> None:
    Path(path).mkdir(parents=True, exist_ok=True)


def is_demo_mode() -> bool:
    """演示模式：跳过登录/session 校验，使用 mock 用户。"""
    return _parse_bool(os.getenv("DEMO_MODE"), default=False)
