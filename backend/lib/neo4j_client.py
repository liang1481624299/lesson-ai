import os
from typing import Any

from neo4j import GraphDatabase


class Neo4jConnectionManager:
    """按需初始化 Neo4j 驱动，避免未配置时阻塞服务启动。"""

    def __init__(self) -> None:
        self._driver = None

    def _load_config(self) -> tuple[str | None, str | None, str | None]:
        uri = os.getenv("NEO4J_URI")
        username = os.getenv("NEO4J_USERNAME")
        password = os.getenv("NEO4J_PASSWORD")
        return uri, username, password

    def is_configured(self) -> bool:
        uri, username, password = self._load_config()
        return bool(uri and username and password)

    def get_driver(self):
        if self._driver is not None:
            return self._driver

        uri, username, password = self._load_config()
        if not (uri and username and password):
            raise ValueError("Neo4j 环境变量未完整配置")

        self._driver = GraphDatabase.driver(uri, auth=(username, password))
        return self._driver

    def verify_connectivity(self) -> dict[str, Any]:
        driver = self.get_driver()
        driver.verify_connectivity()

        with driver.session() as session:
            result = session.run("RETURN 1 AS ok")
            record = result.single()

        server_info = driver.get_server_info()
        uri, username, _ = self._load_config()

        return {
            "uri": uri,
            "username": username,
            "server_agent": server_info.agent,
            "address": str(server_info.address),
            "query_result": record["ok"] if record else None,
        }


neo4j_conn = Neo4jConnectionManager()
