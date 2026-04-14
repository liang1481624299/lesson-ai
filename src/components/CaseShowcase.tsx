import { useState } from 'react';
import type { TeachingCase, CaseTheme } from '@/types';
import { caseThemes, teachingCases, updateCase, deleteCase, addComment } from '@/data/cases';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Car, 
  Building2, 
  Glasses, 
  Trophy, 
  Sprout, 
  TrafficCone,
  Plus,
  Edit2,
  Trash2,
  MessageCircle,
  Eye,
  ThumbsUp,
  Save,
  X,
  Search,
  BookOpen,
  Clock,
  User
} from 'lucide-react';
import { toast } from 'sonner';

const iconMap: Record<string, React.ElementType> = {
  Car,
  Building2,
  Glasses,
  Trophy,
  Sprout,
  TrafficCone,
};

export const CaseShowcase: React.FC = () => {
  const [cases, setCases] = useState<TeachingCase[]>(teachingCases);
  const [themes] = useState<CaseTheme[]>(caseThemes);
  const [selectedTheme, setSelectedTheme] = useState<string>('all');
  const [selectedCase, setSelectedCase] = useState<TeachingCase | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editedCase, setEditedCase] = useState<TeachingCase | null>(null);
  const [newComment, setNewComment] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newCase, setNewCase] = useState<Partial<TeachingCase>>({
    themeId: 'car',
    grade: '小学',
    subjects: [],
    content: {
      background: '',
      objectives: [],
      activities: [],
      resources: [],
      evaluation: '',
      reflection: '',
    },
  });

  // 过滤案例
  const filteredCases = cases.filter(c => {
    const matchesTheme = selectedTheme === 'all' || c.themeId === selectedTheme;
    const matchesSearch = c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         c.subjects.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesTheme && matchesSearch;
  });

  // 获取主题图标
  const getThemeIcon = (iconName: string) => {
    const Icon = iconMap[iconName] || BookOpen;
    return <Icon className="w-5 h-5" />;
  };

  // 保存编辑
  const handleSaveEdit = () => {
    if (editedCase) {
      updateCase(editedCase);
      setCases([...cases.map(c => c.id === editedCase.id ? editedCase : c)]);
      setSelectedCase(editedCase);
      setIsEditing(false);
      toast.success('案例已保存');
    }
  };

  // 删除案例
  const handleDeleteCase = (caseId: string) => {
    if (confirm('确定要删除这个案例吗？')) {
      deleteCase(caseId);
      setCases(cases.filter(c => c.id !== caseId));
      setSelectedCase(null);
      toast.success('案例已删除');
    }
  };

  // 添加评论
  const handleAddComment = () => {
    if (selectedCase && newComment.trim()) {
      const comment = {
        id: `c-${Date.now()}`,
        author: '张老师',
        content: newComment,
        createdAt: new Date().toISOString(),
      };
      addComment(selectedCase.id, comment);
      const updatedCase = { ...selectedCase, comments: [...selectedCase.comments, comment] };
      setSelectedCase(updatedCase);
      setCases(cases.map(c => c.id === selectedCase.id ? updatedCase : c));
      setNewComment('');
      toast.success('评论已添加');
    }
  };

  // 添加新案例
  const handleAddCase = () => {
    if (newCase.title && newCase.content?.background) {
      const caseToAdd: TeachingCase = {
        id: `case-${Date.now()}`,
        themeId: newCase.themeId || 'car',
        title: newCase.title,
        grade: newCase.grade || '小学',
        subjects: newCase.subjects || ['科学'],
        content: {
          background: newCase.content.background || '',
          objectives: newCase.content.objectives || [],
          activities: newCase.content.activities || [],
          resources: newCase.content.resources || [],
          evaluation: newCase.content.evaluation || '',
          reflection: newCase.content.reflection || '',
        },
        author: '张老师',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        views: 0,
        likes: 0,
        comments: [],
      };
      // 添加到案例列表
      teachingCases.push(caseToAdd);
      setCases([...cases, caseToAdd]);
      setIsAddDialogOpen(false);
      setNewCase({
        themeId: 'car',
        grade: '小学',
        subjects: [],
        content: {
          background: '',
          objectives: [],
          activities: [],
          resources: [],
          evaluation: '',
          reflection: '',
        },
      });
      toast.success('案例已添加');
    }
  };

  // 渲染案例列表
  const renderCaseList = () => (
    <div className="space-y-4">
      {/* 搜索和筛选 */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="搜索案例标题或学科..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto">
              <Plus className="w-4 h-4 mr-2" />
              添加案例
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>添加新案例</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <label className="text-sm font-medium">案例标题</label>
                <Input
                  value={newCase.title || ''}
                  onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
                  placeholder="请输入案例标题"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">主题</label>
                  <select
                    className="w-full h-10 rounded-md border border-input px-3"
                    value={newCase.themeId}
                    onChange={(e) => setNewCase({ ...newCase, themeId: e.target.value })}
                  >
                    {themes.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">学段</label>
                  <select
                    className="w-full h-10 rounded-md border border-input px-3"
                    value={newCase.grade}
                    onChange={(e) => setNewCase({ ...newCase, grade: e.target.value as any })}
                  >
                    <option value="小学">小学</option>
                    <option value="初中">初中</option>
                    <option value="高中">高中</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">案例背景</label>
                <Textarea
                  value={newCase.content?.background || ''}
                  onChange={(e) => setNewCase({
                    ...newCase,
                    content: { ...newCase.content, background: e.target.value } as any
                  })}
                  placeholder="请输入案例背景"
                  rows={4}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>取消</Button>
              <Button onClick={handleAddCase}>添加</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* 主题筛选 */}
      <Tabs value={selectedTheme} onValueChange={setSelectedTheme}>
        <TabsList className="flex-wrap h-auto gap-2">
          <TabsTrigger value="all" className="data-[state=active]:bg-slate-800">
            全部 ({cases.length})
          </TabsTrigger>
          {themes.map(theme => (
            <TabsTrigger 
              key={theme.id} 
              value={theme.id}
              className="data-[state=active]:bg-slate-800"
            >
              <span className="flex items-center gap-1">
                {getThemeIcon(theme.icon)}
                {theme.name} ({theme.caseCount})
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={selectedTheme} className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCases.map(caseItem => {
              const theme = themes.find(t => t.id === caseItem.themeId);
              return (
                <Card 
                  key={caseItem.id} 
                  className="cursor-pointer hover:shadow-lg transition-shadow"
                  onClick={() => {
                    setSelectedCase(caseItem);
                    setEditedCase(caseItem);
                    setIsEditing(false);
                  }}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <Badge 
                        style={{ backgroundColor: theme?.color }}
                        className="text-white"
                      >
                        {theme?.name}
                      </Badge>
                      <Badge variant="outline">{caseItem.grade}</Badge>
                    </div>
                    <CardTitle className="text-base mt-2 line-clamp-2">
                      {caseItem.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-1 mb-3">
                      {caseItem.subjects.map(sub => (
                        <Badge key={sub} variant="secondary" className="text-xs">
                          {sub}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-sm text-slate-500">
                      <span className="flex items-center gap-1">
                        <Eye className="w-4 h-4" />
                        {caseItem.views}
                      </span>
                      <span className="flex items-center gap-1">
                        <ThumbsUp className="w-4 h-4" />
                        {caseItem.likes}
                      </span>
                      <span className="flex items-center gap-1">
                        <MessageCircle className="w-4 h-4" />
                        {caseItem.comments.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-2">
                      作者：{caseItem.author}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );

  // 渲染案例详情
  const renderCaseDetail = () => {
    if (!selectedCase) return null;
    const theme = themes.find(t => t.id === selectedCase.themeId);

    if (isEditing && editedCase) {
      return (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-xl font-bold">编辑案例</h2>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <Button variant="outline" onClick={() => setIsEditing(false)} className="w-full sm:w-auto">
              <X className="w-4 h-4 mr-2" />
              取消
            </Button>
            <Button onClick={handleSaveEdit} className="w-full sm:w-auto">
              <Save className="w-4 h-4 mr-2" />
              保存
            </Button>
          </div>
        </div>

          <Card>
            <CardContent className="p-4 space-y-4">
              <div>
                <label className="text-sm font-medium">案例标题</label>
                <Input
                  value={editedCase.title}
                  onChange={(e) => setEditedCase({ ...editedCase, title: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">案例背景</label>
                <Textarea
                  value={editedCase.content.background}
                  onChange={(e) => setEditedCase({
                    ...editedCase,
                    content: { ...editedCase.content, background: e.target.value }
                  })}
                  rows={4}
                />
              </div>
              <div>
                <label className="text-sm font-medium">教学目标（每行一个）</label>
                <Textarea
                  value={editedCase.content.objectives.join('\n')}
                  onChange={(e) => setEditedCase({
                    ...editedCase,
                    content: { ...editedCase.content, objectives: e.target.value.split('\n').filter(s => s) }
                  })}
                  rows={4}
                />
              </div>
              <div>
                <label className="text-sm font-medium">教学评价</label>
                <Textarea
                  value={editedCase.content.evaluation}
                  onChange={(e) => setEditedCase({
                    ...editedCase,
                    content: { ...editedCase.content, evaluation: e.target.value }
                  })}
                  rows={3}
                />
              </div>
              <div>
                <label className="text-sm font-medium">教学反思</label>
                <Textarea
                  value={editedCase.content.reflection}
                  onChange={(e) => setEditedCase({
                    ...editedCase,
                    content: { ...editedCase.content, reflection: e.target.value }
                  })}
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* 头部 */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge style={{ backgroundColor: theme?.color }} className="text-white">
                {theme?.name}
              </Badge>
              <Badge variant="outline">{selectedCase.grade}</Badge>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold">{selectedCase.title}</h2>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-slate-500">
              <span className="flex items-center gap-1">
                <User className="w-4 h-4" />
                {selectedCase.author}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                {new Date(selectedCase.updatedAt).toLocaleDateString()}
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <Button variant="outline" onClick={() => setIsEditing(true)} className="w-full sm:w-auto">
              <Edit2 className="w-4 h-4 mr-2" />
              编辑
            </Button>
            <Button variant="destructive" onClick={() => handleDeleteCase(selectedCase.id)} className="w-full sm:w-auto">
              <Trash2 className="w-4 h-4 mr-2" />
              删除
            </Button>
          </div>
        </div>

        {/* 学科标签 */}
        <div className="flex flex-wrap gap-2">
          {selectedCase.subjects.map(sub => (
            <Badge key={sub} variant="secondary">{sub}</Badge>
          ))}
        </div>

        <div className="border-t" />

        {/* 内容 */}
        <ScrollArea className="h-[calc(100vh-300px)]">
          <div className="space-y-6 pr-4">
            {/* 案例背景 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">案例背景</h3>
              <p className="text-slate-700">{selectedCase.content.background}</p>
            </section>

            {/* 教学目标 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">教学目标</h3>
              <ul className="space-y-1">
                {selectedCase.content.objectives.map((obj, i) => (
                  <li key={i} className="text-slate-700 flex items-start gap-2">
                    <span className="text-blue-500 font-medium">{i + 1}.</span>
                    {obj}
                  </li>
                ))}
              </ul>
            </section>

            {/* 教学活动 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">教学活动</h3>
              <div className="space-y-3">
                {selectedCase.content.activities.map((act) => (
                  <Card key={act.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">{act.name}</CardTitle>
                        <Badge variant="outline">{act.duration}分钟</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-slate-600 mb-2">{act.description}</p>
                      <ol className="text-sm text-slate-600 space-y-1">
                        {act.steps.map((step, j) => (
                          <li key={j} className="flex items-start gap-2">
                            <span className="text-slate-400">{j + 1}.</span>
                            {step}
                          </li>
                        ))}
                      </ol>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>

            {/* 教学资源 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">教学资源</h3>
              <div className="flex flex-wrap gap-2">
                {selectedCase.content.resources.map((res, i) => (
                  <Badge key={i} variant="outline">{res}</Badge>
                ))}
              </div>
            </section>

            {/* 教学评价 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">教学评价</h3>
              <p className="text-slate-700">{selectedCase.content.evaluation}</p>
            </section>

            {/* 教学反思 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">教学反思</h3>
              <p className="text-slate-700">{selectedCase.content.reflection}</p>
            </section>

            {/* 评论区 */}
            <section>
              <h3 className="text-lg font-semibold mb-2">
                评论建议 ({selectedCase.comments.length})
              </h3>
              <div className="space-y-3">
                {selectedCase.comments.map(comment => (
                  <Card key={comment.id}>
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-sm">{comment.author}</span>
                        <span className="text-xs text-slate-400">
                          {new Date(comment.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">{comment.content}</p>
                    </CardContent>
                  </Card>
                ))}
                <div className="flex flex-col gap-2">
                  <Textarea
                    placeholder="发表您的评论或建议..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    rows={2}
                  />
                  <Button onClick={handleAddComment} className="w-full">
                    <MessageCircle className="w-4 h-4 mr-2" />
                    评论
                  </Button>
                </div>
              </div>
            </section>
          </div>
        </ScrollArea>

        {/* 返回按钮 */}
        <Button variant="outline" onClick={() => setSelectedCase(null)}>
          ← 返回案例列表
        </Button>
      </div>
    );
  };

  return (
    <div className="h-full">
      {selectedCase ? renderCaseDetail() : renderCaseList()}
    </div>
  );
};

export default CaseShowcase;
