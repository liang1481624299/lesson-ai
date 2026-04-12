import os
from pathlib import Path


def _running_in_container() -> bool:
    return Path("/.dockerenv").exists()


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def get_user_auth_db_path() -> str:
    value = os.getenv("USER_AUTH_DB_PATH")
    if value:
        return value
    if _running_in_container():
        return "/data/user_auth.db"
    return "user_auth.db"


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


def ensure_directory(path: str) -> None:
    Path(path).mkdir(parents=True, exist_ok=True)
