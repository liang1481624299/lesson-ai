"""
用户认证模块 - 支持注册、登录和 Session 管理
使用 SQLite 存储用户数据，passlib + argon2 加密密码
"""

import sqlite3
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from passlib.context import CryptContext

from runtime_config import get_session_ttl_hours


# 密码加密上下文（使用 argon2）
pwd_context = CryptContext(
    schemes=["argon2"],
    deprecated="auto"
)


class UserAuthManager:
    """用户认证管理器"""
    
    def __init__(self, db_path: str = "user_auth.db", session_ttl_hours: int | None = None):
        """
        初始化认证管理器
        
        Args:
            db_path: SQLite 数据库文件路径
        """
        self.db_path = db_path
        ttl_hours = session_ttl_hours if session_ttl_hours is not None else get_session_ttl_hours()
        self.session_ttl = timedelta(hours=max(1, ttl_hours))
        self._ensure_db_directory()
        self._init_database()

    def _ensure_db_directory(self):
        """确保 SQLite 所在目录存在。"""
        db_parent = Path(self.db_path).parent
        if str(db_parent) and str(db_parent) != ".":
            db_parent.mkdir(parents=True, exist_ok=True)
    
    def _get_connection(self):
        """获取数据库连接"""
        conn = sqlite3.connect(self.db_path, timeout=10.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row  # 使得可以像字典一样访问行数据
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _cleanup_expired_sessions(self, cursor) -> None:
        """清理已过期 session。"""
        cursor.execute(
            "DELETE FROM sessions WHERE expires_at <= ?",
            (datetime.now().isoformat(),),
        )
    
    def _init_database(self):
        """初始化数据库"""
        conn = None
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # 创建用户表
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT UNIQUE NOT NULL,
                    username TEXT UNIQUE NOT NULL,
                    nickname TEXT,
                    password TEXT NOT NULL,
                    is_admin INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            ''')

            # 创建 session 表，确保容器重启后登录状态仍可恢复
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS sessions (
                    session_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    username TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
                )
            ''')
            
            # 检查表中是否存在 nickname 和 is_admin 列
            cursor.execute("PRAGMA table_info(users)")
            columns = {row[1] for row in cursor.fetchall()}
            
            # 添加缺失的列
            if 'nickname' not in columns:
                cursor.execute("ALTER TABLE users ADD COLUMN nickname TEXT")
                print("✓ 添加 nickname 列")
            
            if 'is_admin' not in columns:
                cursor.execute("ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0")
                print("✓ 添加 is_admin 列")
            
            # 创建索引
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_username ON users(username)
            ''')
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_user_id ON users(user_id)
            ''')
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_is_admin ON users(is_admin)
            ''')
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)
            ''')
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)
            ''')

            self._cleanup_expired_sessions(cursor)
            
            # 检查是否已有用户，如果没有则创建默认管理员账号
            cursor.execute("SELECT COUNT(*) as count FROM users")
            user_count = cursor.fetchone()["count"]
            
            if user_count == 0:
                # 创建默认管理员账号
                admin_user_id = str(uuid.uuid4())
                admin_username = "admin"
                admin_nickname = "管理员"
                admin_password = "admin123"  # 默认密码
                admin_hashed_pwd = pwd_context.hash(admin_password)
                now = datetime.now().isoformat()
                
                cursor.execute('''
                    INSERT INTO users (user_id, username, nickname, password, is_admin, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ''', (admin_user_id, admin_username, admin_nickname, admin_hashed_pwd, 1, now, now))
                
                print(f"✓ 默认管理员账号已创建")
                print(f"  用户名: {admin_username}")
                print(f"  昵称: {admin_nickname}")
                print(f"  密码: {admin_password}")
                print(f"  ⚠️  请在首次登录后立即修改默认密码！")
            
            conn.commit()
            print(f"✓ SQLite 数据库初始化完成: {self.db_path}")
        except Exception as e:
            if conn:
                conn.rollback()
            print(f"✗ 数据库初始化失败: {str(e)}")
            raise
        finally:
            if conn:
                conn.close()
    
    def hash_password(self, password: str) -> str:
        """
        加密密码
        
        Args:
            password: 明文密码
            
        Returns:
            加密后的密码
        """
        return pwd_context.hash(password)
    
    def verify_password(self, plain_password: str, hashed_password: str) -> bool:
        """
        验证密码
        
        Args:
            plain_password: 明文密码
            hashed_password: 加密后的密码
            
        Returns:
            密码是否匹配
        """
        return pwd_context.verify(plain_password, hashed_password)
    
    def register_user(self, username: str, password: str, nickname: str = None, is_admin: int = 0) -> dict:
        """
        用户注册
        
        Args:
            username: 用户名
            password: 密码
            nickname: 用户昵称（可选）
            is_admin: 是否为管理员（0=否，1=是）
            
        Returns:
            注册结果 {"success": bool, "message": str, "user_id": str or None}
        """
        # 验证输入
        if not username or not password:
            return {
                "success": False,
                "message": "用户名和密码不能为空"
            }
        
        if len(password) < 6:
            return {
                "success": False,
                "message": "密码至少需要 6 个字符"
            }
        
        if len(username) < 3:
            return {
                "success": False,
                "message": "用户名至少需要 3 个字符"
            }
        
        conn = None
        try:
            # 加密密码
            hashed_pwd = self.hash_password(password)
            user_id = str(uuid.uuid4())
            now = datetime.now().isoformat()
            
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # 检查用户名是否已存在
            cursor.execute("SELECT user_id FROM users WHERE username = ?", (username,))
            if cursor.fetchone():
                conn.close()
                conn = None
                return {
                    "success": False,
                    "message": "用户名已存在"
                }
            
            cursor.execute('''
                INSERT INTO users (user_id, username, nickname, password, is_admin, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ''', (user_id, username, nickname or username, hashed_pwd, is_admin, now, now))
            
            conn.commit()
            conn.close()
            conn = None
            
            print(f"用户 {username} 注册成功")
            return {
                "success": True,
                "message": f"用户 {username} 注册成功",
                "user_id": user_id
            }
        except sqlite3.IntegrityError as e:
            if conn:
                conn.close()
                conn = None
            if "username" in str(e):
                return {
                    "success": False,
                    "message": "用户名已存在"
                }
            return {
                "success": False,
                "message": f"注册失败: {str(e)}"
            }
        except Exception as e:
            if conn:
                conn.close()
                conn = None
            print(f"用户注册失败: {str(e)}")
            return {
                "success": False,
                "message": f"注册失败: {str(e)}"
            }
        finally:
            if conn:
                conn.close()
    
    def login_user(self, username: str, password: str) -> dict:
        """
        用户登录
        
        Args:
            username: 用户名
            password: 密码
            
        Returns:
            登录结果 {"success": bool, "message": str, "session_id": str or None, "user_id": str or None}
        """
        conn = None
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            self._cleanup_expired_sessions(cursor)
            
            # 查询用户
            cursor.execute("SELECT user_id, password FROM users WHERE username = ?", (username,))
            user_record = cursor.fetchone()
            
            if not user_record:
                return {
                    "success": False,
                    "message": "用户名或密码错误"
                }
            
            user_id = user_record["user_id"]
            hashed_password = user_record["password"]
            
            # 验证密码
            if not self.verify_password(password, hashed_password):
                return {
                    "success": False,
                    "message": "用户名或密码错误"
                }
            
            # 创建 session
            session_id = str(uuid.uuid4())
            created_at = datetime.now()
            expires_at = created_at + self.session_ttl
            cursor.execute(
                '''
                INSERT INTO sessions (session_id, user_id, username, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?)
                ''',
                (
                    session_id,
                    user_id,
                    username,
                    created_at.isoformat(),
                    expires_at.isoformat(),
                ),
            )
            conn.commit()
            
            print(f"用户 {username} 登录成功，session_id: {session_id}")
            return {
                "success": True,
                "message": f"登录成功，欢迎 {username}",
                "session_id": session_id,
                "user_id": user_id
            }
        except Exception as e:
            print(f"用户登录失败: {str(e)}")
            return {
                "success": False,
                "message": f"登录失败: {str(e)}"
            }
        finally:
            if conn:
                conn.close()
    
    def validate_session(self, session_id: str) -> dict:
        """
        验证 session 是否有效
        
        Args:
            session_id: session ID
            
        Returns:
            验证结果 {"valid": bool, "user_id": str or None, "username": str or None}
        """
        conn = None
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            self._cleanup_expired_sessions(cursor)
            cursor.execute(
                '''
                SELECT user_id, username
                FROM sessions
                WHERE session_id = ?
                ''',
                (session_id,),
            )
            session_data = cursor.fetchone()
            conn.commit()
        except Exception as e:
            print(f"session 验证失败: {str(e)}")
            return {
                "valid": False,
                "user_id": None,
                "username": None
            }
        finally:
            if conn:
                conn.close()

        if not session_data:
            return {
                "valid": False,
                "user_id": None,
                "username": None
            }
        
        return {
            "valid": True,
            "user_id": session_data["user_id"],
            "username": session_data["username"]
        }
    
    def logout_user(self, session_id: str) -> dict:
        """
        用户登出
        
        Args:
            session_id: session ID
            
        Returns:
            登出结果 {"success": bool, "message": str}
        """
        conn = None
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT username FROM sessions WHERE session_id = ?", (session_id,))
            session_record = cursor.fetchone()

            if not session_record:
                return {
                    "success": False,
                    "message": "session 不存在"
                }

            cursor.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))
            conn.commit()

            username = session_record["username"]
            print(f"用户 {username} 登出成功")
            return {
                "success": True,
                "message": "登出成功"
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"登出失败: {str(e)}"
            }
        finally:
            if conn:
                conn.close()

    def get_storage_health(self) -> dict:
        """检查 SQLite 文件与 session 表是否可用。"""
        conn = None
        db_directory = Path(self.db_path).parent
        if str(db_directory) in {"", "."}:
            db_directory = Path(".")

        probe_path = db_directory / ".write_probe"
        try:
            self._ensure_db_directory()
            with probe_path.open("w", encoding="utf-8") as probe_file:
                probe_file.write("ok")
            probe_path.unlink(missing_ok=True)

            conn = self._get_connection()
            cursor = conn.cursor()
            cursor.execute(
                '''
                SELECT name
                FROM sqlite_master
                WHERE type = 'table' AND name IN ('users', 'sessions')
                ORDER BY name
                '''
            )
            tables = [row[0] for row in cursor.fetchall()]
            cursor.execute("SELECT 1")

            return {
                "ok": True,
                "db_path": self.db_path,
                "directory": str(db_directory),
                "tables": tables,
                "session_ttl_hours": int(self.session_ttl.total_seconds() // 3600),
            }
        except Exception as e:
            return {
                "ok": False,
                "db_path": self.db_path,
                "directory": str(db_directory),
                "error": str(e),
            }
        finally:
            probe_path.unlink(missing_ok=True)
            if conn:
                conn.close()
    
    def get_user_info(self, user_id: str) -> dict:
        """
        获取用户信息
        
        Args:
            user_id: 用户 ID
            
        Returns:
            用户信息
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            cursor.execute('''
                SELECT user_id, username, nickname, is_admin, created_at, updated_at
                FROM users WHERE user_id = ?
            ''', (user_id,))
            
            user_record = cursor.fetchone()
            conn.close()
            
            if not user_record:
                return {
                    "success": False,
                    "message": "用户不存在"
                }
            
            user = dict(user_record)
            
            return {
                "success": True,
                "user": user
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"获取用户信息失败: {str(e)}"
            }
    
    def update_password(self, user_id: str, old_password: str, new_password: str) -> dict:
        """
        更新密码
        
        Args:
            user_id: 用户 ID
            old_password: 旧密码
            new_password: 新密码
            
        Returns:
            更新结果
        """
        if len(new_password) < 6:
            return {
                "success": False,
                "message": "新密码至少需要 6 个字符"
            }
        
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # 查询用户
            cursor.execute("SELECT username, password FROM users WHERE user_id = ?", (user_id,))
            user_record = cursor.fetchone()
            
            if not user_record:
                conn.close()
                return {
                    "success": False,
                    "message": "用户不存在"
                }
            
            username = user_record["username"]
            hashed_password = user_record["password"]
            
            # 验证旧密码
            if not self.verify_password(old_password, hashed_password):
                conn.close()
                return {
                    "success": False,
                    "message": "旧密码错误"
                }
            
            # 更新密码
            new_hashed_pwd = self.hash_password(new_password)
            cursor.execute('''
                UPDATE users
                SET password = ?, updated_at = ?
                WHERE user_id = ?
            ''', (new_hashed_pwd, datetime.now().isoformat(), user_id))
            
            conn.commit()
            conn.close()
            
            print(f"用户 {username} 密码已更新")
            return {
                "success": True,
                "message": "密码更新成功"
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"密码更新失败: {str(e)}"
            }
    
    def update_user_info(self, user_id: str, nickname: str = None) -> dict:
        """
        更新用户信息（昵称和邮箱）
        
        Args:
            user_id: 用户 ID
            nickname: 新昵称（可选）
            
        Returns:
            更新结果
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # 查询用户
            cursor.execute("SELECT username FROM users WHERE user_id = ?", (user_id,))
            user_record = cursor.fetchone()
            
            if not user_record:
                conn.close()
                return {
                    "success": False,
                    "message": "用户不存在"
                }
            
            username = user_record["username"]
            
            # 更新用户信息
            updates = []
            params = []
            
            if nickname is not None:
                updates.append("nickname = ?")
                params.append(nickname)
            
            if not updates:
                conn.close()
                return {
                    "success": True,
                    "message": "没有信息需要更新"
                }
            
            updates.append("updated_at = ?")
            params.append(datetime.now().isoformat())
            params.append(user_id)
            
            update_query = "UPDATE users SET {} WHERE user_id = ?".format(", ".join(updates))
            cursor.execute(update_query, params)
            conn.commit()
            conn.close()
            
            print(f"用户 {username} 信息已更新")
            return {
                "success": True,
                "message": "用户信息更新成功"
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"用户信息更新失败: {str(e)}"
            }
    
    def set_admin_status(self, user_id: str, is_admin: int) -> dict:
        """
        设置用户管理员状态
        
        Args:
            user_id: 用户 ID
            is_admin: 是否为管理员（0=否，1=是）
            
        Returns:
            设置结果
        """
        try:
            if is_admin not in (0, 1):
                return {
                    "success": False,
                    "message": "is_admin 只能为 0 或 1"
                }
            
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # 查询用户
            cursor.execute("SELECT username FROM users WHERE user_id = ?", (user_id,))
            user_record = cursor.fetchone()
            
            if not user_record:
                conn.close()
                return {
                    "success": False,
                    "message": "用户不存在"
                }
            
            username = user_record["username"]
            
            # 更新管理员状态
            cursor.execute('''
                UPDATE users
                SET is_admin = ?, updated_at = ?
                WHERE user_id = ?
            ''', (is_admin, datetime.now().isoformat(), user_id))
            
            conn.commit()
            conn.close()
            
            status = "管理员" if is_admin else "普通用户"
            print(f"用户 {username} 设置为 {status}")
            return {
                "success": True,
                "message": f"用户已设置为 {status}"
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"设置管理员状态失败: {str(e)}"
            }
    
    def get_all_users(self, is_admin: int = None) -> dict:
        """
        获取所有用户列表
        
        Args:
            is_admin: 筛选条件（0=普通用户，1=管理员，None=全部）
            
        Returns:
            用户列表
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            if is_admin is not None:
                cursor.execute('''
                    SELECT user_id, username, nickname, is_admin, created_at
                    FROM users WHERE is_admin = ? ORDER BY created_at DESC
                ''', (is_admin,))
            else:
                cursor.execute('''
                    SELECT user_id, username, nickname, is_admin, created_at
                    FROM users ORDER BY created_at DESC
                ''')
            
            users = [dict(row) for row in cursor.fetchall()]
            conn.close()
            
            return {
                "success": True,
                "users": users,
                "count": len(users)
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"获取用户列表失败: {str(e)}"
            }
    
    def delete_user(self, user_id: str, password: str) -> dict:
        """
        删除用户
        
        Args:
            user_id: 用户 ID
            password: 密码（验证）
            
        Returns:
            删除结果
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # 查询用户
            cursor.execute("SELECT username, password FROM users WHERE user_id = ?", (user_id,))
            user_record = cursor.fetchone()
            
            if not user_record:
                conn.close()
                return {
                    "success": False,
                    "message": "用户不存在"
                }
            
            username = user_record["username"]
            hashed_password = user_record["password"]
            
            # 验证密码
            if not self.verify_password(password, hashed_password):
                conn.close()
                return {
                    "success": False,
                    "message": "密码错误，无法删除用户"
                }
            
            # 删除用户
            cursor.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
            cursor.execute("DELETE FROM users WHERE user_id = ?", (user_id,))
            conn.commit()
            conn.close()

            print(f"用户 {username} 已删除")
            return {
                "success": True,
                "message": "账户已删除"
            }
        except Exception as e:
            return {
                "success": False,
                "message": f"删除用户失败: {str(e)}"
            }
