import { useState, useEffect } from 'react';
import type { User, NavSection } from '@/types';
import { LoginPage } from '@/components/LoginPage';
import { CaseShowcase } from '@/components/CaseShowcase';
import { CrossDisciplinaryPrep } from '@/components/CrossDisciplinaryPrep';
import { MyPrepPlans } from '@/components/MyPrepPlans';
import { KnowledgeGraphPanorama } from '@/components/KnowledgeGraphPanorama';
import { EditUserDialog } from '@/components/EditUserDialog';
import { ChangePasswordDialog } from '@/components/ChangePasswordDialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  BookOpen,
  Users,
  LogOut,
  Menu,
  X,
  Lightbulb,
  GraduationCap,
  FileText,
  Network
} from 'lucide-react';
import { toast } from 'sonner';
import { getSession, clearSession, logoutUser, validateSession } from '@/lib/session';

// 从localStorage加载保存的板块
const loadSavedSection = (): NavSection => {
  try {
    const saved = localStorage.getItem('appActiveSection');
    if (saved === 'cases' || saved === 'prep' || saved === 'my-plans' || saved === 'knowledge-graph') {
      return saved;
    }
  } catch { /* localStorage not available */ }
  return 'cases';
};

// 保存当前板块到localStorage
const saveActiveSection = (section: NavSection) => {
  try {
    localStorage.setItem('appActiveSection', section);
  } catch { /* localStorage not available */ }
};

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>(loadSavedSection);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [changePasswordDialogOpen, setChangePasswordDialogOpen] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  // 保存当前板块到localStorage（仅在初始加载完成后）
  useEffect(() => {
    if (initialLoadComplete) {
      saveActiveSection(activeSection);
    }
  }, [activeSection, initialLoadComplete]);

  // 在组件挂载时检查会话
  useEffect(() => {
    const checkSession = async () => {
      try {
        // DEMO 模式 / 绕过登录（localStorage.bypassAuth=1 或 VITE_DEMO_MODE=true 时启用）
        if (localStorage.getItem('bypassAuth') === '1' || import.meta.env.VITE_DEMO_MODE === 'true') {
          setUser({ id: 'demo', username: 'demo', name: '演示用户', is_admin: 1 });
          setActiveSection(localStorage.getItem('appActiveSection') === 'knowledge-graph' ? 'knowledge-graph' : 'prep');
          setIsCheckingSession(false);
          setInitialLoadComplete(true);
          toast.success('演示模式已启用');
          return;
        }

        const session = getSession();
        if (session) {
          // 验证会话是否有效
          const isValid = await validateSession(session.sessionId);
          if (isValid) {
            // 恢复用户状态
            setUser({
              id: session.userId,
              username: session.username,
              name: session.nickname,
              is_admin: session.is_admin || 0,
            });

            // 检查是否需要导航到备课页面
            const navigateToPrep = localStorage.getItem('navigateToPrep');
            if (navigateToPrep === 'true') {
              setActiveSection('prep');
              // 清除导航标志
              localStorage.removeItem('navigateToPrep');

              // 检查是否需要收起侧边栏
              const collapseSidebar = localStorage.getItem('collapseSidebar');
              if (collapseSidebar === 'true') {
                setSidebarCollapsed(true);
                // 清除侧边栏收起标志
                localStorage.removeItem('collapseSidebar');
              }
            } else {
                // 检查 URL 中是否包含 planId
                const params = new URLSearchParams(window.location.search);
                const planId = params.get('planId');
                if (planId) {
                  // 只有在没有保存的板块时才跳转到备课区（为了兼容直接带planId的链接）
                  const savedSection = localStorage.getItem('appActiveSection');
                  if (!savedSection || savedSection === 'cases') {
                    setActiveSection('prep');
                  }

                  // 检查是否需要收起侧边栏
                  const collapseSidebar = localStorage.getItem('collapseSidebar');
                  if (collapseSidebar === 'true') {
                    setSidebarCollapsed(true);
                    localStorage.removeItem('collapseSidebar');
                  }
               }
               // 删除非管理员的默认重定向，让持久化机制自然工作
            }

            toast.success(`欢迎回来，${session.nickname}！`);
          } else {
            // 会话无效，清空
            clearSession();
          }
        }
      } catch (error) {
        console.error('会话检查失败:', error);
      } finally {
        setIsCheckingSession(false);
        setInitialLoadComplete(true);
      }
    };

    checkSession();
  }, []);

  // 处理登录
  const handleLogin = (userData: { username: string; name: string; is_admin?: number }) => {
    setUser({
      id: '1',
      username: userData.username,
      name: userData.name,
      is_admin: userData.is_admin || 0,
    });
    // 登录后恢复保存的板块（如果存在且用户有权限访问）
    const savedSection = loadSavedSection();
    if (savedSection === 'cases' && !userData.is_admin) {
      // 非管理员无法访问 cases 板块，回到 prep
      setActiveSection('prep');
    } else {
      // 使用保存的板块或默认板块
      setActiveSection(savedSection);
    }
    setInitialLoadComplete(true);
    toast.success(`欢迎回来，${userData.name}！`);
  };

  // 处理登出
  const handleLogout = async () => {
    try {
      const session = getSession();
      if (session) {
        // 调用后端登出接口
        await logoutUser(session.sessionId);
      }
    } catch (error) {
      console.error('登出错误:', error);
      // 即使出错也清空本地状态
      clearSession();
    } finally {
      setUser(null);
      setActiveSection('cases');
      toast.success('已安全退出');
    }
  };

  // 处理编辑用户信息
  const handleEditUser = (updatedUser: User, password: string) => {
    // 更新本地用户状态
    setUser(updatedUser);

    // 记录用户编辑（用于审计或其他目的）
    if (password) {
      console.log('密码已在后端修改');
    } else {
      console.log('用户信息已在后端更新:', updatedUser);
    }
  };

  // 渲染侧边栏
  const renderSidebar = () => {
    if (!user) return null;

    // 仅管理员可见的菜单项
    const navItems = [
      { id: 'prep' as NavSection, name: '跨学科备课区', icon: Users },
      { id: 'my-plans' as NavSection, name: '我的备课方案', icon: FileText },
      { id: 'knowledge-graph' as NavSection, name: '知识图谱全景', icon: Network },
    ];

    // 如果是管理员，添加案例展示菜单
    if (user.is_admin) {
      navItems.unshift({
        id: 'cases' as NavSection,
        name: '人工智能案例展示交流区',
        icon: BookOpen,
      });
    }

    return (
      <div
        className={`bg-slate-900 text-white transition-all duration-300 flex flex-col ${sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
      >
        {/* Logo区域 */}
        <div className="p-4 flex items-center justify-between border-b border-slate-700 whitespace-nowrap">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                <Lightbulb className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-sm">跨学科备课系统</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              // 检查是否在移动端
              const isMobile = window.innerWidth < 768;
              if (isMobile) {
                // 在移动端，关闭侧边栏
                setMobileMenuOpen(false);
              } else {
                // 在桌面端，切换折叠状态
                setSidebarCollapsed(!sidebarCollapsed);
              }
            }}
            className="text-slate-400 hover:text-white hover:bg-slate-800"
          >
            {sidebarCollapsed ? <Menu className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </Button>
        </div>

        {/* 导航菜单 */}
        <ScrollArea className="flex-1 py-4">
          <nav className="space-y-1 px-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveSection(item.id);
                    // 检查是否在移动端
                    const isMobile = window.innerWidth < 768;
                    if (isMobile) {
                      // 在移动端，关闭侧边栏
                      setMobileMenuOpen(false);
                    } else {
                      // 在桌面端，折叠侧边栏
                      setSidebarCollapsed(true);
                    }
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-all whitespace-nowrap ${isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                  title={sidebarCollapsed ? item.name : undefined}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="text-sm font-medium text-left">{item.name}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </ScrollArea>

        {/* 用户信息 */}
        <div className="p-4 border-t border-slate-700">
          {!sidebarCollapsed ? (
            <div className="space-y-3">
              <div
                className="flex items-center gap-3 px-2 py-2 rounded-full hover:bg-slate-800 cursor-pointer transition-colors"
                onClick={() => setEditDialogOpen(true)}
              >
                <div className="w-10 h-10 bg-gradient-to-br from-green-400 to-blue-500 rounded-full flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{user.name}</p>
                  <p className="text-xs text-slate-400 truncate">{user.username}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="w-full text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4 mr-2" />
                退出登录
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              className="w-full text-slate-400 hover:text-white hover:bg-slate-800"
              title="退出登录"
            >
              <LogOut className="w-5 h-5" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  // 渲染主内容区
  const renderMainContent = () => {
    if (isCheckingSession) {
      return (
        <div className="w-full h-screen flex items-center justify-center bg-slate-50">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-4" />
            <p className="text-slate-600">加载中...</p>
          </div>
        </div>
      );
    }

    if (!user) {
      return <LoginPage onLogin={handleLogin} />;
    }

    // 非管理员尝试访问案例区时自动切换到备课区
    const currentSection = activeSection === 'cases' && !user.is_admin ? 'prep' : activeSection;

    return (
      <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-50">
        {/* 顶部标题栏 */}
        <header className="bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-slate-800">
                {currentSection === 'cases' ? '人工智能案例展示交流区' :
                 currentSection === 'prep' ? '跨学科备课区' :
                 currentSection === 'knowledge-graph' ? '知识图谱全景' : '我的备课方案'}
              </h1>
              <p className="text-sm text-slate-500">
                {currentSection === 'cases'
                  ? '浏览、编辑和评论跨学科AI教学案例'
                  : currentSection === 'prep'
                  ? '使用智能体协同设计跨学科教学方案'
                  : currentSection === 'knowledge-graph'
                  ? '查看完整的知识图谱结构'
                  : '管理和查看我的备课方案'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-right">
                <p className="text-sm font-medium">{user.name}</p>
                <p className="text-xs text-slate-400">教师</p>
              </div>
            </div>
          </div>
        </header>

        {/* 内容区域 */}
        <main className="flex-1 overflow-hidden p-6">
          <ScrollArea className="h-full">
            <div className="h-full">
              {currentSection === 'cases' ? <CaseShowcase /> :
               currentSection === 'prep' ? (
                 <CrossDisciplinaryPrep
                   prepPlanId={new URLSearchParams(window.location.search).get('planId') || undefined}
                 />
               ) :
               currentSection === 'knowledge-graph' ? (
                 <KnowledgeGraphPanorama />
               ) :
               <MyPrepPlans />}
            </div>
          </ScrollArea>
        </main>
      </div>
    );
  };

  // 移动端菜单状态
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex h-screen bg-slate-50">
      {/* 桌面端侧边栏 */}
      <div className="hidden md:flex">
        {renderSidebar()}
      </div>

      {/* 移动端侧边栏 */}
      <div className="md:hidden">
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
        )}
        <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white transition-transform duration-300 transform ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          {renderSidebar()}
        </div>
      </div>

      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* 移动端顶部导航栏 */}
        <header className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen(true)}
              className="text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </Button>
            <h1 className="text-lg font-bold text-slate-800">跨学科备课系统</h1>
          </div>
        </header>

        {renderMainContent()}
      </div>

      <EditUserDialog
        open={editDialogOpen}
        user={user}
        onOpenChange={setEditDialogOpen}
        onSave={handleEditUser}
        onChangePassword={() => {
          setEditDialogOpen(false);
          setChangePasswordDialogOpen(true);
        }}
      />
      <ChangePasswordDialog
        open={changePasswordDialogOpen}
        onOpenChange={setChangePasswordDialogOpen}
      />
    </div>
  );
}

export default App;
