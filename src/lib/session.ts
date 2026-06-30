/**
 * Session 管理工具 - 处理用户会话的保存和验证
 */

export interface SessionData {
  sessionId: string;
  userId: string;
  username: string;
  nickname: string;
  is_admin?: number; // 0 = 非管理员, 1 = 管理员
}

const SESSION_KEY = 'user_session';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 天

/**
 * Cookie 操作辅助函数 - 设置 cookie
 */
const setCookie = (name: string, value: string, maxAge: number = SESSION_MAX_AGE): void => {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}`;
  } catch (error) {
    console.error('设置 cookie 失败:', error);
  }
};

/**
 * Cookie 操作辅助函数 - 读取 cookie
 */
const getCookie = (name: string): string | null => {
  try {
    const cookies = document.cookie.split('; ');
    for (const cookie of cookies) {
      const [key, value] = cookie.split('=');
      if (key === name && value) {
        return decodeURIComponent(value);
      }
    }
    return null;
  } catch (error) {
    console.error('读取 cookie 失败:', error);
    return null;
  }
};

/**
 * Cookie 操作辅助函数 - 删除 cookie
 */
const deleteCookie = (name: string): void => {
  try {
    document.cookie = `${name}=; path=/; max-age=0`;
  } catch (error) {
    console.error('删除 cookie 失败:', error);
  }
};

/**
 * 保存会话信息到 Cookie
 */
export const saveSession = (sessionData: SessionData): void => {
  try {
    setCookie(SESSION_KEY, JSON.stringify(sessionData));
  } catch (error) {
    console.error('保存会话失败:', error);
  }
};

/**
 * 从 Cookie 读取会话信息
 */
export const getSession = (): SessionData | null => {
  try {
    const data = getCookie(SESSION_KEY);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('读取会话失败:', error);
    return null;
  }
};

/**
 * 清空会话信息
 */
export const clearSession = (): void => {
  try {
    deleteCookie(SESSION_KEY);
  } catch (error) {
    console.error('清空会话失败:', error);
  }
};

/**
 * 验证会话是否有效（10秒超时）
 */
export const validateSession = async (sessionId: string): Promise<boolean> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`/api/auth/validate?session_id=${sessionId}`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        return false;
      }
      const data = await response.json();
      return data.valid === true;
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error: any) {
    // 超时或网络错误，不要阻塞 UI
    if (error.name === 'AbortError') {
      console.warn('会话验证超时');
    } else {
      console.error('会话验证失败:', error);
    }
    return false;
  }
};

/**
 * 获取用户信息
 */
export const getUserInfo = async (userId: string, sessionId: string) => {
  try {
    const response = await fetch(`/api/auth/user/${userId}?session_id=${sessionId}`);
    if (!response.ok) {
      return null;
    }
    const data = await response.json();
    return data.user;
  } catch (error) {
    console.error('获取用户信息失败:', error);
    return null;
  }
};

/**
 * 更新用户信息（昵称和邮箱）
 */
export const updateUserInfo = async (
  sessionId: string,
  nickname?: string,
): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await fetch(
      `/api/auth/user-info?session_id=${encodeURIComponent(sessionId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: nickname || undefined,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        message: data.detail || data.message || '更新用户信息失败',
      };
    }

    return { success: true, message: '用户信息更新成功' };
  } catch (error) {
    console.error('更新用户信息失败:', error);
    return {
      success: false,
      message: '更新失败，请检查网络连接',
    };
  }
};

/**
 * 更新密码
 */
export const updatePassword = async (
  sessionId: string,
  oldPassword: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await fetch(
      `/api/auth/password?session_id=${encodeURIComponent(sessionId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        message: data.detail || data.message || '密码更新失败',
      };
    }

    return { success: true, message: '密码更新成功' };
  } catch (error) {
    console.error('更新密码失败:', error);
    return {
      success: false,
      message: '更新失败，请检查网络连接',
    };
  }
};

/**
 * 登出用户
 */
export const logoutUser = async (sessionId: string): Promise<boolean> => {
  try {
    const response = await fetch(`/api/auth/logout?session_id=${encodeURIComponent(sessionId)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (response.ok) {
      clearSession();
      return true;
    }
    return false;
  } catch (error) {
    console.error('登出失败:', error);
    // 即使网络错误也清空本地会话
    clearSession();
    return false;
  }
};
