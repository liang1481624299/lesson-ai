import { useState } from 'react';
import type { User, NavSection } from '@/types';
import { LoginPage } from '@/components/LoginPage';
import { CaseShowcase } from '@/components/CaseShowcase';
import { CrossDisciplinaryPrep } from '@/components/CrossDisciplinaryPrep';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  BookOpen, 
  Users, 
  LogOut, 
  Menu,
  X,
  Lightbulb,
  GraduationCap
} from 'lucide-react';
import { toast } from 'sonner';

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('cases');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // 处理登录
  const handleLogin = (userData: { username: string; name: string }) => {
    setUser({
      id: '1',
      username: userData.username,
      name: userData.name,
    });
    toast.success(`欢迎回来，${userData.name}！`);
  };

  // 处理登出
  const handleLogout = () => {
    setUser(null);
    setActiveSection('cases');
    toast.success('已安全退出');
  };

  // 渲染侧边栏
  const renderSidebar = () => {
    if (!user) return null;

    const navItems = [
      { id: 'cases' as NavSection, name: '人工智能案例展示交流区', icon: BookOpen },
      { id: 'prep' as NavSection, name: '跨学科备课区', icon: Users },
    ];

    return (
      <div 
        className={`bg-slate-900 text-white transition-all duration-300 flex flex-col ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        {/* Logo区域 */}
        <div className="p-4 flex items-center justify-between border-b border-slate-700">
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
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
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
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-all ${
                    isActive 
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
              <div className="flex items-center gap-3">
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
    if (!user) {
      return <LoginPage onLogin={handleLogin} />;
    }

    return (
      <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-50">
        {/* 顶部标题栏 */}
        <header className="bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-slate-800">
                {activeSection === 'cases' ? '人工智能案例展示交流区' : '跨学科备课区'}
              </h1>
              <p className="text-sm text-slate-500">
                {activeSection === 'cases' 
                  ? '浏览、编辑和评论跨学科AI教学案例' 
                  : '使用智能体协同设计跨学科教学方案'}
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
            <div className="max-w-6xl mx-auto">
              {activeSection === 'cases' ? <CaseShowcase /> : <CrossDisciplinaryPrep />}
            </div>
          </ScrollArea>
        </main>
      </div>
    );
  };

  return (
    <div className="flex h-screen">
      {renderSidebar()}
      {renderMainContent()}
    </div>
  );
}

export default App;
