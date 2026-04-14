import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { AlertCircle, BookOpen, Users, Lightbulb } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { saveSession } from '@/lib/session';

interface LoginPageProps {
  onLogin: (user: { username: string; name: string; is_admin?: number }) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // 注册表单状态
  const [regUsername, setRegUsername] = useState('');
  const [regName, setRegName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username,
          password,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.detail || data.message || '登录失败，请检查账号密码');
        setIsLoading(false);
        return;
      }

      const data = await response.json();
      const { session_id, user_id } = data;

      // 获取用户完整信息
      const userInfoResponse = await fetch(`/api/auth/user/${user_id}?session_id=${session_id}`);
      if (!userInfoResponse.ok) {
        setError('获取用户信息失败');
        setIsLoading(false);
        return;
      }

      const userInfoData = await userInfoResponse.json();
      const userInfo = userInfoData.user;

      // 保存会话信息到 localStorage
      saveSession({
        sessionId: session_id,
        userId: user_id,
        username: userInfo.username,
        nickname: userInfo.nickname || userInfo.username,
        is_admin: userInfo.is_admin || 0,
      });

      // 调用父组件的回调
      onLogin({
        username: userInfo.username,
        name: userInfo.nickname || userInfo.username,
        is_admin: userInfo.is_admin || 0,
      });
    } catch (err) {
      setError('登录失败，请检查网络连接');
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // 验证字段
    if (!regUsername.trim()) {
      setError('用户名不能为空');
      return;
    }
    if (!regName.trim()) {
      setError('昵称不能为空');
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      setError('密码至少需要6个字符');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: regUsername,
          nickname: regName,
          password: regPassword,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.detail || data.message || '注册失败，请检查输入信息');
        setIsLoading(false);
        return;
      }

      // 注册成功，切换回登录页面并自动填充用户名
      setUsername(regUsername);
      setPassword('');
      setRegUsername('');
      setRegName('');
      setRegPassword('');
      setRegConfirmPassword('');
      setIsRegistering(false);
      setError('');
      setIsLoading(false);
    } catch (err) {
      setError('注册失败，请检查网络连接');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 overflow-y-auto">
      <div className="w-full max-w-5xl mx-auto p-4 py-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center min-h-screen">
        {/* 左侧介绍 */}
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-4xl font-bold text-slate-800">
              跨学科备课与案例交流系统
            </h1>
            <p className="text-lg text-slate-600">
              基于人工智能的跨学科教学设计与案例分享平台
            </p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white/80 backdrop-blur rounded-xl p-4 shadow-sm">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mb-3">
                <BookOpen className="w-5 h-5 text-blue-600" />
              </div>
              <h3 className="font-semibold text-slate-800 mb-1">案例展示</h3>
              <p className="text-sm text-slate-600">17+ 跨学科AI教学案例</p>
            </div>
            <div className="bg-white/80 backdrop-blur rounded-xl p-4 shadow-sm">
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center mb-3">
                <Users className="w-5 h-5 text-purple-600" />
              </div>
              <h3 className="font-semibold text-slate-800 mb-1">协同备课</h3>
              <p className="text-sm text-slate-600">4个智能体辅助设计</p>
            </div>
            <div className="bg-white/80 backdrop-blur rounded-xl p-4 shadow-sm">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center mb-3">
                <Lightbulb className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="font-semibold text-slate-800 mb-1">知识图谱</h3>
              <p className="text-sm text-slate-600">可视化知识结构</p>
            </div>
          </div>

          <div className="bg-white/60 backdrop-blur rounded-xl p-4">
            <h4 className="font-medium text-slate-700 mb-2">系统特色</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                覆盖小学、初中、高中全学段
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                6大主题：汽车、桥梁、AR、体育、农业、交通
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                智能备课助手全流程支持
              </li>
            </ul>
          </div>
        </div>

        {/* 右侧登录表单 */}
        <Card className="shadow-xl border-0 bg-white/90 backdrop-blur">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold text-center">
              {isRegistering ? '用户注册' : '用户登录'}
            </CardTitle>
            <CardDescription className="text-center">
              {isRegistering ? '创建新账号进入系统' : '请输入账号密码进入系统'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* 标签切换 */}
            <div className="flex gap-2 mb-6 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setIsRegistering(false);
                  setError('');
                }}
                className={`flex-1 py-2 px-3 rounded-md font-medium transition-all ${
                  !isRegistering
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegistering(true);
                  setError('');
                }}
                className={`flex-1 py-2 px-3 rounded-md font-medium transition-all ${
                  isRegistering
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                注册
              </button>
            </div>

            {/* 登录表单 */}
            {!isRegistering ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                
                <div className="space-y-2">
                  <Label htmlFor="username">账号</Label>
                  <Input
                    id="username"
                    type="text"
                    placeholder="请输入账号"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-11"
                    disabled={isLoading}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="password">密码</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="请输入密码"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11"
                    disabled={isLoading}
                  />
                </div>

                <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-700">
                  <p className="font-medium mb-1">登录提示：</p>
                  <p>请输入您的账号和密码登录系统</p>
                </div>
                
                <Button
                  type="submit"
                  className="w-full h-11 text-base"
                  disabled={isLoading}
                >
                  {isLoading ? '登录中...' : '登录'}
                </Button>
              </form>
            ) : (
              /* 注册表单 */
              <form onSubmit={handleRegister} className="space-y-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                
                <div className="space-y-2">
                  <Label htmlFor="reg-username">用户名</Label>
                  <Input
                    id="reg-username"
                    type="text"
                    placeholder="请输入用户名"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    className="h-11"
                    disabled={isLoading}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reg-name">昵称</Label>
                  <Input
                    id="reg-name"
                    type="text"
                    placeholder="请输入昵称"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="h-11"
                    disabled={isLoading}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="reg-password">密码</Label>
                  <Input
                    id="reg-password"
                    type="password"
                    placeholder="请输入密码（至少6个字符）"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="h-11"
                    disabled={isLoading}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reg-confirm-password">确认密码</Label>
                  <Input
                    id="reg-confirm-password"
                    type="password"
                    placeholder="请再次输入密码"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    className="h-11"
                    disabled={isLoading}
                  />
                </div>

                <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-700">
                  <p className="font-medium mb-1">注册提示：</p>
                  <p>密码至少6个字符</p>
                </div>
                
                <Button
                  type="submit"
                  className="w-full h-11 text-base"
                  disabled={isLoading}
                >
                  {isLoading ? '注册中...' : '注册'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LoginPage;
