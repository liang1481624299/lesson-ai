import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { PrepStep,KnowledgeGraph,TeachingDesign, AgentMessage } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Play,
  Compass,
  Palette,
  Users,
  ClipboardCheck,
  CheckCircle2,
  Send,
  RotateCcw,
  Lightbulb,
  BookOpen,
  Award,
  ArrowRight,
  Loader2,
  Save,
  GraduationCap,
  Sprout,
} from 'lucide-react';
import { toast } from 'sonner';
import { KnowledgeGraph as KnowledgeGraphComponent } from './KnowledgeGraph';
import { getSession } from '@/lib/session';
import { invokeAgent, invokeNavigatorWithKG, savePrepPlan, updatePrepPlan, type AgentType } from '@/lib/agent';
import { extractJsonFromResponse, queryNationalResources } from '@/lib/chat';

// 默认回复模板
const DEFAULT_REPLIES = {
  collaborator: `嗯，这个想法不错。我们可以试试在教学活动中加入这个思路。`,
};

// 从不完整的JSON字符串中提取并修复JSON对象
const extractAndFixJson = (content: string): any | null => {
  try {
    // 方法1：尝试直接解析
    return JSON.parse(content);
  } catch {
    // 方法2：尝试匹配 ```json...``` 代码块
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[1]);
      } catch { /* JSON parse failed */ }
    }

    // 方法3：尝试找到第一个 { 到最后一个 } 的完整对象
    const firstBrace = content.indexOf('{');
    const lastBrace = content.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const jsonStr = content.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(jsonStr);
      } catch { /* JSON parse failed */ }
    }

    // 方法4：尝试找到第一个 [ 到最后一个 ] 的完整数组
    const firstBracket = content.indexOf('[');
    const lastBracket = content.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      const jsonStr = content.slice(firstBracket, lastBracket + 1);
      try {
        return JSON.parse(jsonStr);
      } catch { /* JSON parse failed */ }
    }

    // 方法5：尝试修复常见的JSON问题
    const fixed = content
      .replace(/,\s*}/g, '}')  // 移除尾随逗号
      .replace(/,\s*]/g, ']')
      .replace(/'/g, '"')      // 单引号改双引号
      .replace(/(\w+):/g, '"$1":')  // 添加引号到键名
      .replace(/: "([^"]*)"([^,"\s]*)/g, ': "$1$2"'); // 修复值中的引号

    try {
      return JSON.parse(fixed);
    } catch { /* JSON parse failed */ }
  }

  console.error('无法修复JSON:', content.slice(0, 200));
  return null;
};

// 智能体提示词模板现在由agentService处理
// 默认回复模板现在由agentService处理

// 从localStorage加载状态（带 TTL 过期机制）
type PrepState = {
  currentStep: PrepStep;
  topic: string;
  agentOutputs: Record<string, any>;
  feedback: Record<string, string>;
  collaboratorMessages: AgentMessage[];
  finalDesign: TeachingDesign | null;
};

const PREP_STATE_KEY = 'crossDisciplinaryPrepState';
const PREP_STATE_TTL = 2 * 60 * 60 * 1000; // 2 小时过期

const loadState = (): PrepState => {
  try {
    const savedRaw = localStorage.getItem(PREP_STATE_KEY);
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      // 检查 TTL：如果保存时间超过 2 小时则自动清除
      if (saved._savedAt && Date.now() - saved._savedAt > PREP_STATE_TTL) {
        console.log('备课状态已过期（超过 2 小时），自动清除');
        localStorage.removeItem(PREP_STATE_KEY);
        return getDefaultState();
      }
      const { _savedAt, ...state } = saved;
      return state as PrepState;
    }
  } catch (error) {
    console.error('Failed to load state from localStorage:', error);
  }
  return getDefaultState();
};

const getDefaultState = (): PrepState => ({
  currentStep: 'start',
  topic: '',
  agentOutputs: {},
  feedback: {},
  collaboratorMessages: [],
  finalDesign: null,
});

// 保存状态到localStorage（附带时间戳）
const saveState = (state: PrepState) => {
  try {
    localStorage.setItem(PREP_STATE_KEY, JSON.stringify({
      ...state,
      _savedAt: Date.now(),
    }));
  } catch (error) {
    console.error('Failed to save state to localStorage:', error);
  }
};

export interface CrossDisciplinaryPrepProps {
  prepPlanId?: string;
}

export const CrossDisciplinaryPrep: React.FC<CrossDisciplinaryPrepProps> = ({ prepPlanId }) => {
  const [currentStep, setCurrentStep] = useState<PrepStep>(loadState().currentStep);
  const [topic, setTopic] = useState(loadState().topic);
  const [agentOutputs, setAgentOutputs] = useState<Record<string, any>>(loadState().agentOutputs);
  const [feedback, setFeedback] = useState<Record<string, string>>(loadState().feedback);
  const [collaboratorMessages, setCollaboratorMessages] = useState<AgentMessage[]>(loadState().collaboratorMessages);
  const [collaboratorInput, setCollaboratorInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [agentErrors, setAgentErrors] = useState<Record<string, string>>({});
  const [finalDesign, setFinalDesign] = useState<TeachingDesign | null>(loadState().finalDesign);
  const [isSaving, setIsSaving] = useState(false);
  const [planId, setPlanId] = useState<string | undefined>(prepPlanId);
  const [resourceUrls, setResourceUrls] = useState<Record<string, string>>({});
  const [nationalResources, setNationalResources] = useState<{ 国平台资源: Array<{ name: string; url: string; description: string; type: string }>; 其他科普资源: Array<{ name: string; url: string; description: string; type: string }> }>({ 国平台资源: [], 其他科普资源: [] });

  // 用于跟踪当前正在进行的API请求
  const abortControllerRef = useRef<AbortController | null>(null);

  // 保存状态到localStorage
  useEffect(() => {
    saveState({
      currentStep,
      topic,
      agentOutputs,
      feedback,
      collaboratorMessages,
      finalDesign,
    });
  }, [currentStep, topic, agentOutputs, feedback, collaboratorMessages, finalDesign]);

  // 当designer输出加载完成后，查询国平台资源
  useEffect(() => {
    const fetchNationalResources = async () => {
      const designerOutput = agentOutputs.designer;
      if (designerOutput && topic) {
        // 调用新的 API 查询国平台资源
        const resources = await queryNationalResources(topic, 6);

        // 检查是否有任何分组的资源
        const hasResources = resources.国平台资源?.length > 0 || resources.其他科普资源?.length > 0;
        if (hasResources) {
          // 存储完整的资源列表
          setNationalResources(resources);

          // 构建资源映射（包含URL）
          const urlMap: Record<string, string> = {};
          [...(resources.国平台资源 || []), ...(resources.其他科普资源 || [])].forEach((res: any) => {
            if (res.name && res.url) {
              // 使用资源名称作为key存储URL
              urlMap[res.name] = res.url;
            }
          });

          // 更新资源URL映射
          if (Object.keys(urlMap).length > 0) {
            setResourceUrls(prev => ({ ...prev, ...urlMap }));
          }

          const totalCount = (resources.国平台资源?.length || 0) + (resources.其他科普资源?.length || 0);
          console.log(`成功从数据库查询到 ${totalCount} 个国平台资源`);
          console.log('查询到的资源:', resources);
        } else {
          console.log('未查询到国平台资源');
          setNationalResources({ 国平台资源: [], 其他科普资源: [] });
        }
      }
    };

    fetchNationalResources();
  }, [agentOutputs.designer, topic]);

  // 重新备课函数
  const handleRestartPrep = useCallback(() => {
    // 取消当前正在进行的API请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    // 重置所有状态
    setCurrentStep('start');
    setTopic('');
    setAgentOutputs({});
    setAgentErrors({});
    setFeedback({});
    setCollaboratorMessages([]);
    setCollaboratorInput('');
    setIsProcessing(false);
    setFinalDesign(null);
  }, []);

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      // 取消所有正在进行的API请求
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  // 处理开始备课
  const handleStart = () => {
    if (!topic.trim()) {
      toast.error('请输入备课主题');
      return;
    }
    setCurrentStep('navigator');
    simulateAgentOutput('navigator');
  };

  // 调用AI智能体API（兼容旧API名称）
  const simulateAgentOutput = async (agentId: string) => {
    setIsProcessing(true);

    // 创建新的AbortController
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      // 根据agentId确定context
      let context: any;
      if (agentId === 'designer') {
        context = agentOutputs.navigator;
      } else if (agentId === 'collaborator' || agentId === 'evaluator') {
        context = agentOutputs.designer;
      }

      // 对navigator使用带知识图谱查询的流程
      let response: any;
      if (agentId === 'navigator') {
        response = await invokeNavigatorWithKG(topic);
      } else {
        response = await invokeAgent(agentId as AgentType, topic, context);
      }

      if (!response.success) {
        throw new Error(response.error || 'API请求失败');
      }

      let output: any = response.data;

      // 处理特殊情况：如果是字符串且看起来像JSON，尝试解析
      if (typeof output === 'string') {
        try {
          // 尝试提取JSON内容
          const extracted = extractJsonFromResponse(output);
          output = JSON.parse(extracted);
        } catch {
          console.log('JSON解析失败，尝试修复JSON...');
          // 尝试本地修复：提取完整的JSON对象
          const fixedJson = extractAndFixJson(output);
          if (fixedJson) {
            output = fixedJson;
          } else {
            throw new Error('API返回的数据格式不正确');
          }
        }
      }

      // 为navigator智能体特别处理knowledgeGraph
      if (agentId === 'navigator' && output.knowledgeGraph) {
        output.knowledgeGraph = output.knowledgeGraph as KnowledgeGraph;
      }

      setAgentOutputs(prev => ({ ...prev, [agentId]: output }));
      // 成功时清除该智能体的错误状态
      setAgentErrors(prev => { const next = { ...prev }; delete next[agentId]; return next; });
    } catch (error) {
      // 忽略由于取消请求导致的错误
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('API调用失败:', error);
        const errorMsg = error.message || '服务暂时不可用，请稍后重试';
        toast.error('智能体分析失败：' + errorMsg);
        // 记录错误状态，用于 UI 展示
        setAgentErrors(prev => ({ ...prev, [agentId]: errorMsg }));
      }
      // 只有当前控制器仍然生效时才重置 loading，防止新请求被旧请求错误重置
      if (abortControllerRef.current === abortController) {
        setIsProcessing(false);
      }
    } finally {
      // 只有当当前控制器与我们创建的控制器相同时才设置isProcessing为false
      // 这样可以确保在重新开始备课时不会覆盖新的状态
      if (abortControllerRef.current === abortController) {
        setIsProcessing(false);
        abortControllerRef.current = null;
      }
    }
  };

  // 提交反馈
  const handleSubmitFeedback = async (agentId: string, userInput?: string) => {
    const fb = userInput !== undefined ? userInput : feedback[agentId];
    if (!fb?.trim() && agentId !== 'collaborator') {
      toast.error('请输入您的建议');
      return;
    }

    if (agentId === 'collaborator') {
      setIsProcessing(true);

      // 创建新的AbortController
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        // 使用新的agentService
        const response = await invokeAgent('collaboratorChat', topic, agentOutputs.designer, fb);
        const replyContent = response.success ? (response.data || DEFAULT_REPLIES.collaborator) : DEFAULT_REPLIES.collaborator;

        const reply: AgentMessage = {
          id: `msg-${Date.now()}-reply`,
          agentId: 'collaborator',
          type: 'output',
          content: replyContent,
          timestamp: new Date().toISOString(),
        };
        setCollaboratorMessages(prev => [...prev, reply]);
      } catch (error) {
        // 忽略由于取消请求导致的错误
        if (error instanceof Error && error.name !== 'AbortError') {
          console.error('协作导师回复失败:', error);
          const reply: AgentMessage = {
            id: `msg-${Date.now()}-reply`,
            agentId: 'collaborator',
            type: 'output',
            content: DEFAULT_REPLIES.collaborator,
            timestamp: new Date().toISOString(),
          };
          setCollaboratorMessages(prev => [...prev, reply]);
        }
        // 只有当前控制器仍然生效时才重置 loading
        if (abortControllerRef.current === abortController) {
          setIsProcessing(false);
        }
      } finally {
        // 只有当当前控制器与我们创建的控制器相同时才设置isProcessing为false
        if (abortControllerRef.current === abortController) {
          if (agentId !== 'collaborator') {
            setFeedback({ ...feedback, [agentId]: '' });
          }
          setIsProcessing(false);
          abortControllerRef.current = null;
        }
      }
    } else {
      // 其他智能体进入下一步
      const steps: PrepStep[] = ['start', 'navigator', 'designer', 'collaborator', 'evaluator', 'end'];
      const currentIndex = steps.indexOf(currentStep as PrepStep);
      const nextStep = steps[currentIndex + 1];

      if (nextStep) {
        setCurrentStep(nextStep);
        if (nextStep !== 'end') {
          simulateAgentOutput(nextStep);
        } else {
          generateFinalDesign();
        }
      }
    }
  };

  // 协作导师完成
  const handleCollaboratorComplete = () => {
    setCurrentStep('evaluator');
    simulateAgentOutput('evaluator');
  };

  // 生成最终教学设计
  const generateFinalDesign = () => {
    const design: TeachingDesign = {
      topic: topic,
      drivingQuestion: agentOutputs.navigator?.drivingQuestion || '',
      knowledgeGraph: agentOutputs.navigator?.knowledgeGraph || { nodes: [], links: [] },
      objectives: agentOutputs.designer?.objectives || [],
      activities: agentOutputs.designer?.activitySequence?.map((a: any) => ({
        id: `act-${a.name}`,
        name: a.name,
        phase: a.phase,
        duration: a.duration,
        description: `${a.phase}环节：${a.name}`,
        objectives: a.objectives,
        resources: a.resources,
        steps: ['步骤1', '步骤2', '步骤3']
      })) || [],
      resources: agentOutputs.designer?.resources || [],
      evaluation: {
        dimensions: agentOutputs.evaluator?.dimensionMapping || [],
        rubrics: agentOutputs.evaluator?.rubrics || [],
        evidenceCollection: agentOutputs.evaluator?.evidenceCollection || []
      },
      gradeLevel: '高中',
      subjects: ['物理', '数学', '信息技术', '通用技术']
    };
    setFinalDesign(design);
  };

  // 保存备课方案到数据库
  const handleSavePrepPlan = async () => {
    // 从 session 获取用户 ID
    const session = getSession();
    if (!session) {
      toast.error('用户未登录，请先登录');
      return;
    }

    const userId = session.userId;

    // 准备保存的数据 - 包含当前阶段所有状态
    const saveData = {
      currentStep,
      topic,
      agentOutputs,
      finalDesign,
      teachingDesign: agentOutputs?.designer,
      collaborationResult: agentOutputs?.collaborator,
      evaluationResult: agentOutputs?.evaluator,
      conversationHistory: collaboratorMessages
    };

    // 生成保存标题
    const saveTitle = topic || `备课方案 - ${new Date().toLocaleString()}`;

    setIsSaving(true);

    try {
      // 准备保存的数据
      const prepPlanData = {
        title: saveTitle,
        topic: topic || '未指定主题',
        content: saveData,
        user_id: userId,
        current_step: currentStep
      };

      let result;
      if (planId) {
        // 更新已存在的方案
        result = await updatePrepPlan(planId, prepPlanData, session.sessionId);
      } else {
        // 创建新方案
        result = await savePrepPlan(prepPlanData, session.sessionId);
      }

      if (result.success) {
        // 保存成功后，记录返回的方案ID（如果是新创建的）
        if (!planId && result.planId) {
          setPlanId(result.planId);
        }
        toast.success('备课方案保存成功');
      } else {
        toast.error('保存失败：' + (result.message || '未知错误'));
      }
    } catch (error) {
      console.error('保存备课方案失败:', error);
      toast.error('保存失败，请稍后重试');
    } finally {
      setIsSaving(false);
    }
  };

  // 渲染流程导航
  const renderFlowNav = () => {
    const steps = [
      { id: 'start', name: '开始', icon: Play },
      { id: 'navigator', name: '智识导航员', icon: Compass },
      { id: 'designer', name: '课程设计师', icon: Palette },
      { id: 'collaborator', name: '协作导师', icon: Users },
      { id: 'evaluator', name: '评价分析员', icon: ClipboardCheck },
      { id: 'end', name: '结束', icon: CheckCircle2 },
    ];

    return (
      <div className="bg-slate-50 p-4 rounded-lg mb-6">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isActive = currentStep === step.id;
            const isCompleted = steps.findIndex(s => s.id === currentStep) > index;

            return (
              <React.Fragment key={step.id}>
                <div
                  className={`flex flex-col items-center gap-2 px-2 py-1 ${
                    isActive ? 'text-blue-600' : isCompleted ? 'text-green-600' : 'text-slate-400'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    isActive ? 'bg-blue-100 ring-2 ring-blue-500' :
                    isCompleted ? 'bg-green-100' : 'bg-slate-200'
                  }`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-medium whitespace-nowrap">{step.name}</span>
                </div>
                {index < steps.length - 1 && (
                  <ArrowRight className={`w-4 h-4 shrink-0 ${
                    isCompleted ? 'text-green-500' : 'text-slate-300'
                  }`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
        {currentStep !== 'start' && (
          <div className="flex justify-end mt-4 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSavePrepPlan}
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  保存方案
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRestartPrep}
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              重新备课
            </Button>
          </div>
        )}
      </div>
    );
  };

  // 渲染开始页面
  const renderStartPage = () => (
    <Card className="text-center py-12">
      <CardContent>
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Lightbulb className="w-8 h-8 text-blue-600" />
        </div>
        <h3 className="text-xl font-bold mb-2">开始跨学科备课</h3>
        <p className="text-slate-600 mb-6 max-w-md mx-auto">
          请描述您的备课需求，我们的四个智能体将协同为您设计完整的跨学科教学方案
        </p>
        <div className="max-w-lg mx-auto space-y-4">
          <Textarea
            placeholder="例如：我是一个物理教师，想开展汽车主题的备课讨论"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            rows={4}
          />
          <Button onClick={handleStart} size="lg" className="w-full">
            <Play className="w-5 h-5 mr-2" />
            开始备课
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  // 渲染智识导航员
  const renderNavigator = () => {
    const output = agentOutputs.navigator;
    const error = agentErrors['navigator'];
    if (!output) {
      // 错误状态：显示错误信息和重试按钮
      if (error) {
        return (
          <Card className="py-12 text-center border-red-200 bg-red-50">
            <CardContent>
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Compass className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-medium text-red-800 mb-2">智识导航员分析失败</h3>
              <p className="text-sm text-red-600 mb-4 max-w-md mx-auto">{error}</p>
              <Button
                variant="outline"
                onClick={() => simulateAgentOutput('navigator')}
                disabled={isProcessing}
                className="border-red-300 text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                重新分析
              </Button>
            </CardContent>
          </Card>
        );
      }
      // 加载状态
      return (
        <Card className="py-12 text-center">
          <CardContent>
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-500" />
            <p>智识导航员正在分析您的需求...</p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Compass className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <CardTitle>智识导航员</CardTitle>
                <p className="text-sm text-slate-500">科研转化与知识解构专家</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 驱动性问题 */}
            <div>
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-5 rounded-xl border-l-4 border-blue-500">
                <div className="flex items-start gap-3">
                  <Lightbulb className="w-6 h-6 text-blue-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-blue-600 mb-1 font-medium">驱动性问题</p>
                    <p className="text-lg font-medium text-blue-900 leading-relaxed">{output.drivingQuestion}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* 关键概念 */}
            {output.keyConcepts && output.keyConcepts.length > 0 && (
              <div>
                <h4 className="font-medium mb-2 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-500" />
                  关键概念
                </h4>
                <div className="flex flex-wrap gap-2">
                  {output.keyConcepts.map((concept: string, i: number) => (
                    <Badge key={i} variant="secondary" className="text-sm px-3 py-1">
                      {concept}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* 学段建议 */}
            <div>
              <h4 className="font-medium mb-2 flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-blue-500" />
                学段梯度建议
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  { grade: '小学', color: 'green', icon: Sprout, borderColor: 'border-t-green-400', iconColor: 'text-green-500', bgColor: 'bg-green-50' },
                  { grade: '初中', color: 'blue', icon: BookOpen, borderColor: 'border-t-blue-400', iconColor: 'text-blue-500', bgColor: 'bg-blue-50' },
                  { grade: '高中', color: 'purple', icon: GraduationCap, borderColor: 'border-t-purple-400', iconColor: 'text-purple-500', bgColor: 'bg-purple-50' },
                ].filter(({ grade }) => output.gradeSuggestions[grade]).map(({ grade, icon: Icon, borderColor, iconColor, bgColor }) => (
                  <Card key={grade} className={`${borderColor} border-t-2`}>
                    <CardHeader className="pb-2 flex flex-row items-center gap-2">
                      <div className={`w-8 h-8 ${bgColor} rounded-lg flex items-center justify-center`}>
                        <Icon className={`w-4 h-4 ${iconColor}`} />
                      </div>
                      <CardTitle className="text-base">{grade}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-slate-600 leading-relaxed">{output.gradeSuggestions[grade] as string}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 知识图谱 */}
            {output.knowledgeGraph && (
              <div className="border-t pt-4">
                <h4 className="font-medium mb-4 flex items-center gap-2">
                  <Award className="w-4 h-4 text-blue-500" />
                  知识图谱
                </h4>
                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <KnowledgeGraphComponent
                    data={output.knowledgeGraph}
                    width={800}
                    height={400}
                  />
                </div>
              </div>
            )}

            {/* 学科关联 */}
            <div>
              <h4 className="font-medium mb-2">学科概念关联</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {output.subjectConnections.map((conn: any) => (
                  <Card key={conn.subject}>
                    <CardHeader>
                      <CardTitle className="text-base">{conn.subject}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-1">
                        {conn.concepts.map((c: string) => (
                          <Badge key={c} variant="secondary">{c}</Badge>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 反馈输入 */}
            <div className="border-t pt-4">
              <h4 className="font-medium mb-2">您的建议</h4>
              <Textarea
                placeholder="请对以上分析提出建议或修改意见..."
                value={feedback.navigator || ''}
                onChange={(e) => setFeedback({ ...feedback, navigator: e.target.value })}
                rows={3}
              />
              <div className="flex justify-end mt-3">
                <Button onClick={() => handleSubmitFeedback('navigator')}>
                  <Send className="w-4 h-4 mr-2" />
                  提交并继续
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // 渲染课程设计师
  const renderDesigner = () => {
    const output = agentOutputs.designer;
    const error = agentErrors['designer'];
    if (!output) {
      if (error) {
        return (
          <Card className="py-12 text-center border-red-200 bg-red-50">
            <CardContent>
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Palette className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-medium text-red-800 mb-2">课程设计师分析失败</h3>
              <p className="text-sm text-red-600 mb-4 max-w-md mx-auto">{error}</p>
              <Button
                variant="outline"
                onClick={() => simulateAgentOutput('designer')}
                disabled={isProcessing}
                className="border-red-300 text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                重新分析
              </Button>
            </CardContent>
          </Card>
        );
      }
      return (
        <Card className="py-12 text-center">
          <CardContent>
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-purple-500" />
            <p>课程设计师正在设计教学方案...</p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                <Palette className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <CardTitle>课程设计师</CardTitle>
                <p className="text-sm text-slate-500">项目式学习架构师</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 学习目标 */}
            <div>
              <h4 className="font-medium mb-2 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-500" />
                学习目标
              </h4>
              <div className="space-y-2">
                {output.objectives.map((obj: any) => (
                  <div key={obj.id} className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                    <Badge style={{
                      backgroundColor: obj.dimension === '知识' ? '#3b82f6' :
                                      obj.dimension === '能力' ? '#10b981' : '#f59e0b'
                    }}>{obj.dimension}</Badge>
                    <div>
                      <span className="text-sm text-slate-500">{obj.subject} · {obj.grade}</span>
                      <p className="text-slate-700">{obj.content}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 活动序列 */}
            <div>
              <h4 className="font-medium mb-2">目标-活动-知识序列</h4>
              <div className="space-y-3">
                {output.activitySequence.map((act: any, i: number) => (
                  <Card key={i}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge>{act.phase}</Badge>
                          <CardTitle className="text-base">{act.name}</CardTitle>
                        </div>
                        <span className="text-sm text-slate-500">{act.duration}</span>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-1">
                        {act.resources.map((r: string) => (
                          <Badge key={r} variant="outline">{r}</Badge>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 资源推荐 */}
            <div>
              {/* 国平台资源 */}
              {nationalResources.国平台资源?.length > 0 && (
                <>
                  <h4 className="font-medium mb-2">国平台资源</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
                    {nationalResources.国平台资源.map((res, index) => (
                      <Card
                        key={`national-${index}`}
                        className="cursor-pointer hover:bg-slate-50 transition-colors"
                        onClick={() => {
                          const url = res.url;
                          if (url) {
                            window.open(url, '_blank', 'noopener,noreferrer');
                          } else {
                            window.open(`https://www.eduyun.cn`, '_blank', 'noopener,noreferrer');
                          }
                        }}
                      >
                        <CardContent className="py-1">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-medium">{res.name}</p>
                              <p className="text-sm text-slate-500">{res.description}</p>
                            </div>
                            <Badge variant="outline">{res.type}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              )}

              {/* 其他科普资源 */}
              {nationalResources.其他科普资源?.length > 0 && (
                <>
                  <h4 className="font-medium mb-2">其他科普资源</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
                    {nationalResources.其他科普资源.map((res, index) => (
                      <Card
                        key={`other-${index}`}
                        className="cursor-pointer hover:bg-slate-50 transition-colors"
                        onClick={() => {
                          const url = res.url;
                          if (url) {
                            window.open(url, '_blank', 'noopener,noreferrer');
                          } else {
                            window.open(`https://www.eduyun.cn`, '_blank', 'noopener,noreferrer');
                          }
                        }}
                      >
                        <CardContent className="py-1">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-medium">{res.name}</p>
                              <p className="text-sm text-slate-500">{res.description}</p>
                            </div>
                            <Badge variant="outline">{res.type}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              )}

              {/* 如果都没有，显示后备资源 */}
              {nationalResources.国平台资源?.length === 0 && nationalResources.其他科普资源?.length === 0 && output.resources?.length > 0 && (
                <>
                  <h4 className="font-medium mb-2">推荐资源</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {output.resources.map((res: any) => (
                      <Card
                        key={res.id}
                        className="cursor-pointer hover:bg-slate-50 transition-colors"
                        onClick={() => {
                          const url = resourceUrls[res.name];
                          if (url) {
                            window.open(url, '_blank', 'noopener,noreferrer');
                          } else {
                            window.open(`https://www.eduyun.cn`, '_blank', 'noopener,noreferrer');
                          }
                        }}
                      >
                        <CardContent className="py-1">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-medium">{res.name}</p>
                              <p className="text-sm text-slate-500">{res.description}</p>
                            </div>
                            <Badge variant="outline">{res.type}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* 反馈输入 */}
            <div className="border-t pt-4">
              <h4 className="font-medium mb-2">您的建议</h4>
              <Textarea
                placeholder="请对以上设计方案提出建议或修改意见..."
                value={feedback.designer || ''}
                onChange={(e) => setFeedback({ ...feedback, designer: e.target.value })}
                rows={3}
              />
              <div className="flex justify-end mt-3">
                <Button onClick={() => handleSubmitFeedback('designer')}>
                  <Send className="w-4 h-4 mr-2" />
                  提交并继续
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // 渲染协作导师
  const renderCollaborator = () => {
    const output = agentOutputs.collaborator;
    const error = agentErrors['collaborator'];
    if (!output) {
      if (error) {
        return (
          <Card className="py-12 text-center border-red-200 bg-red-50">
            <CardContent>
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Users className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-medium text-red-800 mb-2">协作导师加载失败</h3>
              <p className="text-sm text-red-600 mb-4 max-w-md mx-auto">{error}</p>
              <Button
                variant="outline"
                onClick={() => simulateAgentOutput('collaborator')}
                disabled={isProcessing}
                className="border-red-300 text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                重新分析
              </Button>
            </CardContent>
          </Card>
        );
      }
      return (
        <Card className="py-12 text-center">
          <CardContent>
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-green-500" />
            <p>协作导师正在准备讨论...</p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <Users className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <CardTitle>协作导师</CardTitle>
                <p className="text-sm text-slate-500">反思性实践引导者</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 多视角提问 */}
            <div>
              <h4 className="font-medium mb-2 flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-green-500" />
                多视角提问
              </h4>
              <div className="space-y-2">
                {output.questions.map((q: string, i: number) => (
                  <div key={i} className="p-3 bg-green-50 rounded-lg flex items-start gap-2">
                    <span className="text-green-600 font-medium">Q{i + 1}.</span>
                    <p className="text-slate-700">{q}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 替代方案 */}
            <div>
              <h4 className="font-medium mb-2">替代方案建议</h4>
              <div className="space-y-2">
                {output.alternatives.map((alt: string, i: number) => (
                  <div key={i} className="p-3 bg-amber-50 rounded-lg flex items-start gap-2">
                    <span className="text-amber-600 font-medium">{i + 1}.</span>
                    <p className="text-slate-700">{alt}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 认知冲突 */}
            <div>
              <h4 className="font-medium mb-2">可能的认知冲突</h4>
              <div className="space-y-2">
                {output.cognitiveConflicts.map((conflict: string, i: number) => (
                  <div key={i} className="p-3 bg-red-50 rounded-lg flex items-start gap-2">
                    <span className="text-red-600 font-medium">!</span>
                    <p className="text-slate-700">{conflict}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 多轮对话区域 */}
            <div className="border-t pt-4">
              <h4 className="font-medium mb-2">讨论交流</h4>
              <ScrollArea className="h-64 border rounded-lg p-3 mb-3">
                <div className="space-y-3">
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-sm text-slate-500 mb-1">协作导师</p>
                    <p>我已经分析了当前的教学设计方案。您对以上问题和建议有什么看法？或者您有其他想要探讨的问题吗？</p>
                  </div>
                  {collaboratorMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg ${
                        msg.type === 'feedback' ? 'bg-blue-50 ml-8' : 'bg-green-50'
                      }`}
                    >
                      <p className="text-sm text-slate-500 mb-1">
                        {msg.type === 'feedback' ? '您' : '协作导师'}
                      </p>
                      <p>{msg.content}</p>
                    </div>
                  ))}
                  {isProcessing && (
                    <div className="flex items-center gap-2 text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      正在思考...
                    </div>
                  )}
                </div>
              </ScrollArea>
              <div className="flex gap-2">
                <Textarea
                  placeholder="输入您的想法或问题..."
                  value={collaboratorInput}
                  onChange={(e) => setCollaboratorInput(e.target.value)}
                  rows={2}
                />
                <Button
                  onClick={() => {
                    if (collaboratorInput.trim()) {
                      const newMsg: AgentMessage = {
                        id: `msg-${Date.now()}`,
                        agentId: 'collaborator',
                        type: 'feedback',
                        content: collaboratorInput,
                        timestamp: new Date().toISOString(),
                      };
                      setCollaboratorMessages([...collaboratorMessages, newMsg]);
                      setCollaboratorInput('');
                      handleSubmitFeedback('collaborator', collaboratorInput);
                    }
                  }}
                  className="shrink-0"
                >
                  <Send className="w-4 h-4 mr-2" />
                  发送
                </Button>
              </div>
              <div className="flex justify-end mt-3">
                <Button variant="outline" onClick={handleCollaboratorComplete}>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  完成讨论，进入下一阶段
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // 渲染评价分析员
  const renderEvaluator = () => {
    const output = agentOutputs.evaluator;
    const error = agentErrors['evaluator'];
    if (!output) {
      if (error) {
        return (
          <Card className="py-12 text-center border-red-200 bg-red-50">
            <CardContent>
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <ClipboardCheck className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-medium text-red-800 mb-2">评价分析员加载失败</h3>
              <p className="text-sm text-red-600 mb-4 max-w-md mx-auto">{error}</p>
              <Button
                variant="outline"
                onClick={() => simulateAgentOutput('evaluator')}
                disabled={isProcessing}
                className="border-red-300 text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                重新分析
              </Button>
            </CardContent>
          </Card>
        );
      }
      return (
        <Card className="py-12 text-center">
          <CardContent>
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-amber-500" />
            <p>评价分析员正在设计评价方案...</p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <CardTitle>评价分析员</CardTitle>
                <p className="text-sm text-slate-500">表现性评价设计师</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 素养映射 */}
            <div>
              <h4 className="font-medium mb-2 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                素养映射
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {output.dimensionMapping.map((dim: any, i: number) => (
                  <Card key={i}>
                    <CardContent className="py-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium">{dim.dimension}</span>
                        <Badge>{(dim.weight * 100).toFixed(0)}%</Badge>
                      </div>
                      <p className="text-sm text-slate-500">
                        关联目标: {dim.objectives.join(', ')}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 评价量规 */}
            <div>
              <h4 className="font-medium mb-2">评价量规</h4>
              <div className="space-y-4">
                {output.rubrics.map((rubric: any) => (
                  <Card key={rubric.id}>
                    <CardHeader>
                      <CardTitle className="text-base">{rubric.dimensionId}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 gap-2">
                        {rubric.levels.map((level: any) => (
                          <div key={level.level} className="border rounded-lg p-4">
                            <Badge className="mb-2">{level.level}</Badge>
                            <p className="text-sm text-slate-600">{level.description}</p>
                            <p className="text-xs text-slate-400 mt-2">{level.criteria}</p>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 证据采集 */}
            <div>
              <h4 className="font-medium mb-2">证据采集规划</h4>
              <div className="space-y-2">
                {output.evidenceCollection.map((evidence: string, i: number) => (
                  <div key={i} className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg">
                    <span className="w-6 h-6 bg-amber-100 rounded-full flex items-center justify-center text-amber-600 text-sm font-medium">
                      {i + 1}
                    </span>
                    <span>{evidence}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 反馈输入 */}
            <div className="border-t pt-4">
              <h4 className="font-medium mb-2">您的建议</h4>
              <Textarea
                placeholder="请对以上评价方案提出建议或修改意见..."
                value={feedback.evaluator || ''}
                onChange={(e) => setFeedback({ ...feedback, evaluator: e.target.value })}
                rows={3}
              />
              <div className="flex justify-end mt-3">
                <Button onClick={() => handleSubmitFeedback('evaluator')}>
                  <Send className="w-4 h-4 mr-2" />
                  提交并完成备课
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // 渲染结束页面
  const renderEndPage = () => {
    if (!finalDesign) {
      return (
        <Card className="py-12 text-center">
          <CardContent>
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-green-500" />
            <p>正在生成最终教学设计...</p>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        <Card className="bg-gradient-to-r from-green-50 to-emerald-50 border-green-200">
          <CardContent className="py-1">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-green-800">备课完成！</h3>
                <p className="text-green-600">您的跨学科教学设计方案已生成</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>完整教学设计</CardTitle>
                <p className="text-sm text-slate-500">{finalDesign.topic}</p>
              </div>
              {/* <div className="flex gap-2">
                <Button variant="outline">
                  <Save className="w-4 h-4 mr-2" />
                  保存
                </Button>
                <Button variant="outline">
                  <Download className="w-4 h-4 mr-2" />
                  导出
                </Button>
              </div> */}
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 基本信息 */}
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{finalDesign.gradeLevel}</Badge>
              {finalDesign.subjects.map(s => (
                <Badge key={s} variant="secondary">{s}</Badge>
              ))}
            </div>

            {/* 驱动性问题 */}
            <div>
              <h4 className="font-medium mb-2">驱动性问题</h4>
              <p className="text-lg text-blue-700 bg-blue-50 p-4 rounded-lg">
                {finalDesign.drivingQuestion}
              </p>
            </div>

            {/* 学习目标 */}
            <div>
              <h4 className="font-medium mb-2">学习目标</h4>
              <div className="space-y-2">
                {finalDesign.objectives.map((obj) => (
                  <div key={obj.id} className="flex items-start gap-2 p-2 bg-slate-50 rounded">
                    <Badge>{obj.subject}</Badge>
                    <span>{obj.content}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 教学活动 */}
            <div>
              <h4 className="font-medium mb-2">教学活动设计</h4>
              <div className="space-y-3">
                {finalDesign.activities.map((act) => (
                  <Card key={act.id}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge>{act.phase}</Badge>
                          <CardTitle className="text-base">{act.name}</CardTitle>
                        </div>
                        <span className="text-sm text-slate-500">{act.duration}</span>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-slate-600">{act.description}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 教学评价 */}
            <div>
              <h4 className="font-medium mb-2">教学评价</h4>
              <div className="space-y-2">
                {finalDesign.evaluation.dimensions.map((dim: any) => (
                  <div key={dim.dimension} className="flex items-center justify-between p-3 bg-slate-50 rounded">
                    <span>{dim.dimension}</span>
                    <Badge>{(dim.weight * 100).toFixed(0)}%</Badge>
                  </div>
                ))}
              </div>
            </div>

            {/* 重新开始 */}
            <div className="flex justify-center pt-4 border-t">
              <Button onClick={() => {
                setCurrentStep('start');
                setTopic('');
                setAgentOutputs({});
                setAgentErrors({});
                setFeedback({});
                setCollaboratorMessages([]);
                setFinalDesign(null);
              }}>
                <RotateCcw className="w-4 h-4 mr-2" />
                开始新的备课
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {renderFlowNav()}
      {currentStep === 'start' && renderStartPage()}
      {currentStep === 'navigator' && renderNavigator()}
      {currentStep === 'designer' && renderDesigner()}
      {currentStep === 'collaborator' && renderCollaborator()}
      {currentStep === 'evaluator' && renderEvaluator()}
      {currentStep === 'end' && renderEndPage()}
    </div>
  );
};

export default CrossDisciplinaryPrep;
