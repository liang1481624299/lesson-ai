import { useState } from 'react';
import type { PrepStep, KnowledgeGraph, TeachingDesign, AgentMessage } from '@/types';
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
  Target,
  Award,
  ArrowRight,
  Loader2,
  Save,
  Download
} from 'lucide-react';
import { toast } from 'sonner';
import { KnowledgeGraph as KnowledgeGraphComponent } from './KnowledgeGraph';

const mockCarKnowledgeGraph: KnowledgeGraph = {
  nodes: [
    { id: 'car', label: '汽车', type: 'concept', subject: '通用技术', grade: '高中' },
    { id: 'energy', label: '能量', type: 'concept', subject: '物理', grade: '高中' },
    { id: 'motion', label: '运动', type: 'concept', subject: '物理', grade: '高中' },
    { id: 'physics', label: '物理学', type: 'standard', subject: '物理', grade: '高中' },
    { id: 'math', label: '数学', type: 'standard', subject: '数学', grade: '高中' },
  ],
  links: [
    { id: 'link-1', source: 'car', target: 'energy', type: 'related' },
    { id: 'link-2', source: 'car', target: 'motion', type: 'related' },
    { id: 'link-3', source: 'energy', target: 'physics', type: 'leads_to' },
    { id: 'link-4', source: 'motion', target: 'physics', type: 'leads_to' },
    { id: 'link-5', source: 'motion', target: 'math', type: 'leads_to' },
  ],
};

export const CrossDisciplinaryPrep: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<PrepStep>('start');
  const [topic, setTopic] = useState('');
  const [agentOutputs, setAgentOutputs] = useState<Record<string, any>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [collaboratorMessages, setCollaboratorMessages] = useState<AgentMessage[]>([]);
  const [collaboratorInput, setCollaboratorInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [finalDesign, setFinalDesign] = useState<TeachingDesign | null>(null);

  // 处理开始备课
  const handleStart = () => {
    if (!topic.trim()) {
      toast.error('请输入备课主题');
      return;
    }
    setCurrentStep('navigator');
    simulateAgentOutput('navigator');
  };

  // 提取Markdown代码块中的内容
  const extractCodeBlock = (content: string): string => {
    // 匹配Markdown代码块，如 ```json ... ```
    const codeBlockRegex = /```[\s\S]*?\n([\s\S]*?)\n```/;
    const match = content.match(codeBlockRegex);
    if (match && match[1]) {
      console.log('提取到Markdown代码块内容');
      return match[1].trim();
    }
    return content;
  };

  // 调用后端API获取智能体输出
  const simulateAgentOutput = async (agentId: string) => {
    setIsProcessing(true);
    
    try {
      // 根据智能体类型构建请求消息
      let prompt = '';
      switch (agentId) {
        case 'navigator':
          prompt = `你是智识导航员，负责科研转化与知识解构。请基于以下备课主题生成：\n\n主题：${topic}\n\n请输出以下内容，格式为JSON：\n{\n  "drivingQuestion": "驱动性问题",\n  "gradeSuggestions": {\n    "小学": "小学学段建议",\n    "初中": "初中学段建议",\n    "高中": "高中学段建议"\n  },\n  "keyConcepts": ["关键概念1", "关键概念2"],\n  "subjectConnections": [\n    { "subject": "学科名称", "concepts": ["概念1", "概念2"] }\n  ],\n  "knowledgeGraph": {\n    "nodes": [\n      { "id": "节点ID", "label": "节点名称", "type": "类型" }\n    ],\n    "links": [\n      { "source": "源节点ID", "target": "目标节点ID" }\n    ]\n  }\n}`;
          break;
        case 'designer':
          const navigatorOutput = agentOutputs.navigator;
          prompt = `你是课程设计师，负责项目式学习架构。请基于以下信息设计教学方案：\n\n主题：${topic}\n驱动性问题：${navigatorOutput?.drivingQuestion || ''}\n关键概念：${navigatorOutput?.keyConcepts?.join(', ') || ''}\n学科关联：${JSON.stringify(navigatorOutput?.subjectConnections || [])}\n\n请输出以下内容，格式为JSON：\n{\n  "objectives": [\n    { "id": "目标ID", "subject": "学科", "grade": "学段", "content": "目标内容", "dimension": "维度" }\n  ],\n  "activitySequence": [\n    { "phase": "阶段", "name": "活动名称", "duration": 时长, "objectives": ["目标ID"], "resources": ["资源"] }\n  ],\n  "resources": [\n    { "id": "资源ID", "name": "资源名称", "type": "类型", "source": "来源", "description": "描述" }\n  ]\n}`;
          break;
        case 'collaborator':
          const designerOutput = agentOutputs.designer;
          prompt = `你是协作导师，负责反思性实践引导。请基于以下教学设计方案生成：\n\n主题：${topic}\n学习目标：${JSON.stringify(designerOutput?.objectives || [])}\n教学活动：${JSON.stringify(designerOutput?.activitySequence || [])}\n\n请输出以下内容，格式为JSON：\n{\n  "questions": ["问题1", "问题2"],\n  "alternatives": ["替代方案1", "替代方案2"],\n  "cognitiveConflicts": ["认知冲突1", "认知冲突2"]\n}`;
          break;
        case 'evaluator':
          const designerOutputForEvaluator = agentOutputs.designer;
          prompt = `你是评估分析员，负责表现性评价设计。请基于以下教学设计方案生成评价方案：\n\n主题：${topic}\n学习目标：${JSON.stringify(designerOutputForEvaluator?.objectives || [])}\n教学活动：${JSON.stringify(designerOutputForEvaluator?.activitySequence || [])}\n\n请输出以下内容，格式为JSON：\n{\n  "dimensionMapping": [\n    { "dimension": "维度", "objectives": ["目标ID"], "weight": 权重 }\n  ],\n  "rubrics": [\n    {\n      "id": "量规ID",\n      "dimensionId": "维度ID",\n      "levels": [\n        { "level": "等级", "description": "描述", "criteria": "标准" }\n      ]\n    }\n  ],\n  "evidenceCollection": ["证据1", "证据2"]\n}`;
          break;
      }
      
      // 调用后端API
      const backendURL = '/api/chat' // 'http://localhost:3000/api/chat' // star
      const response = await fetch(backendURL, {
        method: 'post',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: prompt,
          model: 'glm-4',
          stream: false, // 使用同步模式获取完整结果
        }),
      });
      
      if (!response.ok) {
        throw new Error('API请求失败');
      }
      
      const data = await response.json();
      
      // 提取并解析API返回的JSON数据
      const content = extractCodeBlock(data.content || '');
      let output: any;
      
      try {
        output = JSON.parse(content);
        console.log(`成功解析${agentId}的JSON响应`);
      } catch (parseError) {
        console.error('JSON解析失败:', parseError);
        console.error('原始响应内容:', content);
        // 解析失败时使用默认数据
        throw new Error('API返回的数据格式不正确');
      }
      
      // 确保知识图谱类型正确
      if (agentId === 'navigator' && output.knowledgeGraph) {
        output.knowledgeGraph = output.knowledgeGraph as KnowledgeGraph;
      }
      
      setAgentOutputs(prev => ({ ...prev, [agentId]: output }));
    } catch (error) {
      console.error('API调用失败:', error);
      toast.error('智能体分析失败，请稍后重试');
      // 失败时使用模拟数据作为备用
      let output: any;
      switch (agentId) {
        case 'navigator':
          output = {
            drivingQuestion: '如何设计一辆既节能又高效的新能源汽车？',
            knowledgeGraph: {
              nodes: [
                { id: 'car', label: '汽车', type: 'core' },
                { id: 'energy', label: '能量', type: 'concept' },
                { id: 'motion', label: '运动', type: 'concept' },
                { id: 'design', label: '设计', type: 'skill' },
                { id: 'data', label: '数据', type: 'skill' },
                { id: 'physics', label: '物理', type: 'subject' },
                { id: 'math', label: '数学', type: 'subject' },
                { id: 'it', label: '信息技术', type: 'subject' },
                { id: 'tech', label: '通用技术', type: 'subject' }
              ],
              links: [
                { source: 'car', target: 'energy' },
                { source: 'car', target: 'motion' },
                { source: 'car', target: 'design' },
                { source: 'car', target: 'data' },
                { source: 'energy', target: 'physics' },
                { source: 'motion', target: 'physics' },
                { source: 'motion', target: 'math' },
                { source: 'design', target: 'it' },
                { source: 'design', target: 'tech' },
                { source: 'data', target: 'math' },
                { source: 'data', target: 'it' }
              ]
            } as KnowledgeGraph,
            gradeSuggestions: {
              '小学': '通过简单模型了解汽车基本构造，培养科学兴趣',
              '初中': '探究汽车运动原理，理解能量转化，学习基础编程',
              '高中': '深入分析汽车动力学，进行工程设计和数学建模'
            },
            keyConcepts: ['能量转化', '运动定律', '工程设计', '数据分析'],
            subjectConnections: [
              { subject: '物理', concepts: ['牛顿定律', '功和功率', '能量守恒'] },
              { subject: '数学', concepts: ['函数关系', '数据分析', '数学建模'] },
              { subject: '信息技术', concepts: ['编程控制', '传感器应用'] },
              { subject: '通用技术', concepts: ['工程设计', '产品制作'] },
            ]
          };
          break;
        case 'designer':
          output = {
            objectives: [
              { id: 'o1', subject: '物理', grade: '高中', content: '理解牛顿运动定律在汽车运动中的应用', dimension: '知识' },
              { id: 'o2', subject: '物理', grade: '高中', content: '能够分析汽车的能量转化过程', dimension: '能力' },
              { id: 'o3', subject: '数学', grade: '高中', content: '建立汽车运动的数学模型', dimension: '能力' },
              { id: 'o4', subject: '信息技术', grade: '高中', content: '编写程序控制智能小车', dimension: '能力' },
              { id: 'o5', subject: '通用技术', grade: '高中', content: '按照工程设计流程完成汽车模型制作', dimension: '素养' },
            ],
            activitySequence: [
              { phase: '导入', name: '汽车发展历史探究', duration: 40, objectives: ['o1'], resources: ['视频资料'] },
              { phase: '探究', name: '汽车运动原理实验', duration: 80, objectives: ['o1', 'o2'], resources: ['实验器材'] },
              { phase: '实践', name: '智能小车设计与制作', duration: 120, objectives: ['o3', 'o4', 'o5'], resources: ['制作套件'] },
              { phase: '总结', name: '成果展示与评价', duration: 40, objectives: ['o5'], resources: ['评价量规'] },
            ],
            resources: [
              { id: 'r1', name: '国家中小学智慧教育平台-物理课程', type: '平台', source: '国家平台', description: '牛顿运动定律相关课程资源' },
              { id: 'r2', name: 'Arduino编程入门', type: '文档', source: '开源社区', description: 'Arduino基础编程教程' },
              { id: 'r3', name: '新能源汽车科普视频', type: '视频', source: 'B站', description: '介绍新能源汽车原理' },
            ]
          };
          break;
        case 'collaborator':
          output = {
            questions: [
              '如果学生已经学过牛顿定律，如何设计更有挑战性的活动？',
              '如何平衡理论学习和实践操作的时间分配？',
              '对于基础较弱的学生，可以提供哪些支持？'
            ],
            alternatives: [
              '可以引入真实汽车数据，进行更复杂的数学建模',
              '可以增加小组竞赛环节，提高学生参与度',
              '可以邀请工程师进行线上讲座，增强真实感'
            ],
            cognitiveConflicts: [
              '学生可能认为速度大的汽车一定功率大，如何引导他们理解功率与速度、力的关系？',
              '学生可能混淆能量守恒与能量转化效率的概念'
            ]
          };
          break;
        case 'evaluator':
          output = {
            dimensionMapping: [
              { dimension: '物理观念', objectives: ['o1', 'o2'], weight: 0.25 },
              { dimension: '科学思维', objectives: ['o3'], weight: 0.25 },
              { dimension: '科学探究', objectives: ['o4'], weight: 0.25 },
              { dimension: '工程实践', objectives: ['o5'], weight: 0.25 },
            ],
            rubrics: [
              {
                id: 'r1',
                dimensionId: '物理观念',
                levels: [
                  { level: '优秀', description: '能够准确运用物理概念分析汽车运动', criteria: '分析全面，计算准确' },
                  { level: '良好', description: '基本理解物理概念，分析有少量错误', criteria: '分析基本正确' },
                  { level: '合格', description: '理解部分概念，需要提示', criteria: '能完成简单分析' },
                  { level: '待改进', description: '概念理解不清，无法正确分析', criteria: '需要大量帮助' },
                ]
              },
              {
                id: 'r2',
                dimensionId: '工程实践',
                levels: [
                  { level: '优秀', description: '独立完成设计制作，作品功能完善', criteria: '作品优秀，有创新' },
                  { level: '良好', description: '基本完成制作，作品功能正常', criteria: '作品完整' },
                  { level: '合格', description: '在帮助下完成制作', criteria: '作品基本可用' },
                  { level: '待改进', description: '无法完成基本制作', criteria: '需要重新学习' },
                ]
              }
            ],
            evidenceCollection: [
              '实验报告（过程记录、数据分析）',
              '设计图纸和制作日志',
              '程序代码和测试视频',
              '小组互评和自评表',
              '最终作品展示和答辩'
            ]
          };
          break;
      }
      setAgentOutputs(prev => ({ ...prev, [agentId]: output }));
    } finally {
      setIsProcessing(false);
    }
  };

  // 提交反馈
  const handleSubmitFeedback = async (agentId: string) => {
    const fb = feedback[agentId];
    if (!fb?.trim() && agentId !== 'collaborator') {
      toast.error('请输入您的建议');
      return;
    }

    if (agentId === 'collaborator') {
      // 协作导师多轮交互
      const newMessage: AgentMessage = {
        id: `msg-${Date.now()}`,
        agentId: 'collaborator',
        type: 'feedback',
        content: fb,
        timestamp: new Date().toISOString(),
      };
      setCollaboratorMessages(prev => [...prev, newMessage]);
      
      // 调用后端API获取智能体回复
      setIsProcessing(true);
      
      try {
        const prompt = `作为协作导师（反思性实践引导者），请针对用户的反馈给出专业的回应和建议。用户反馈："${fb}"。请保持对话的连贯性和专业性，提供具体的改进建议。`;
        
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: prompt,
            model: 'glm-4',
            stream: false,
          }),
        });
        
        if (!response.ok) {
          throw new Error('API请求失败');
        }
        
        const data = await response.json();
        const replyContent = data.content || `感谢您的反馈！针对您的建议"${fb}"，我认为可以进一步优化教学设计。比如，我们可以增加一个"故障诊断"环节，让学生在调试过程中发现问题并解决，这样能更好地培养他们的问题解决能力。您觉得这个建议如何？`;
        
        const reply: AgentMessage = {
          id: `msg-${Date.now()}-reply`,
          agentId: 'collaborator',
          type: 'output',
          content: replyContent,
          timestamp: new Date().toISOString(),
        };
        setCollaboratorMessages(prev => [...prev, reply]);
      } catch (error) {
        console.error('协作导师回复失败:', error);
        // 失败时使用默认回复
        const reply: AgentMessage = {
          id: `msg-${Date.now()}-reply`,
          agentId: 'collaborator',
          type: 'output',
          content: `感谢您的反馈！针对您的建议"${fb}"，我认为可以进一步优化教学设计。比如，我们可以增加一个"故障诊断"环节，让学生在调试过程中发现问题并解决，这样能更好地培养他们的问题解决能力。您觉得这个建议如何？`,
          timestamp: new Date().toISOString(),
        };
        setCollaboratorMessages(prev => [...prev, reply]);
      } finally {
        setFeedback({ ...feedback, [agentId]: '' });
        setIsProcessing(false);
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
      knowledgeGraph: agentOutputs.navigator?.knowledgeGraph || ({
        nodes: [
          { id: 'car', label: '汽车', type: 'core' },
          { id: 'energy', label: '能量', type: 'concept' },
          { id: 'motion', label: '运动', type: 'concept' },
          { id: 'design', label: '设计', type: 'skill' },
          { id: 'data', label: '数据', type: 'skill' },
          { id: 'physics', label: '物理', type: 'subject' },
          { id: 'math', label: '数学', type: 'subject' },
          { id: 'it', label: '信息技术', type: 'subject' },
          { id: 'tech', label: '通用技术', type: 'subject' }
        ],
        links: [
          { source: 'car', target: 'energy' },
          { source: 'car', target: 'motion' },
          { source: 'car', target: 'design' },
          { source: 'car', target: 'data' },
          { source: 'energy', target: 'physics' },
          { source: 'motion', target: 'physics' },
          { source: 'motion', target: 'math' },
          { source: 'design', target: 'it' },
          { source: 'design', target: 'tech' },
          { source: 'data', target: 'math' },
          { source: 'data', target: 'it' }
        ]
      } as KnowledgeGraph),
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

  // 渲染流程导航
  const renderFlowNav = () => {
    const steps = [
      { id: 'start', name: '开始', icon: Play },
      { id: 'navigator', name: '智识导航员', icon: Compass },
      { id: 'designer', name: '课程设计师', icon: Palette },
      { id: 'collaborator', name: '协作导师', icon: Users },
      { id: 'evaluator', name: '评估分析员', icon: ClipboardCheck },
      { id: 'end', name: '结束', icon: CheckCircle2 },
    ];

    return (
      <div className="flex items-center justify-between bg-slate-50 p-4 rounded-lg mb-6 overflow-x-auto">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isActive = currentStep === step.id;
          const isCompleted = steps.findIndex(s => s.id === currentStep) > index;
          
          return (
            <div key={step.id} className="flex items-center">
              <div 
                className={`flex flex-col items-center gap-2 min-w-[80px] ${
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
                <ArrowRight className={`w-4 h-4 mx-2 shrink-0 ${
                  isCompleted ? 'text-green-500' : 'text-slate-300'
                }`} />
              )}
            </div>
          );
        })}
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
            placeholder="例如：我是一个高中物理教师，想开展汽车主题的备课讨论..."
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
    if (!output) {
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
              <h4 className="font-medium mb-2 flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-500" />
                驱动性问题
              </h4>
              <div className="bg-blue-50 p-4 rounded-lg">
                <p className="text-lg font-medium text-blue-800">{output.drivingQuestion}</p>
              </div>
            </div>

            {/* 学段建议 */}
            <div>
              <h4 className="font-medium mb-2">学段梯度建议</h4>
              <div className="grid grid-cols-3 gap-3">
                {Object.entries(output.gradeSuggestions).map(([grade, suggestion]) => (
                  <Card key={grade}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{grade}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-slate-600">{suggestion as string}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* 知识图谱 */}
            <div>
              <h4 className="font-medium mb-2">跨学科知识图谱</h4>
              <KnowledgeGraphComponent 
                data={output.knowledgeGraph} 
                width={760} 
                height={400}
              />
            </div>

            {/* 学科关联 */}
            <div>
              <h4 className="font-medium mb-2">学科概念关联</h4>
              <div className="grid grid-cols-2 gap-3">
                {output.subjectConnections.map((conn: any) => (
                  <Card key={conn.subject}>
                    <CardHeader className="pb-2">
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
    if (!output) {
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
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge>{act.phase}</Badge>
                          <CardTitle className="text-base">{act.name}</CardTitle>
                        </div>
                        <span className="text-sm text-slate-500">{act.duration}分钟</span>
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
              <h4 className="font-medium mb-2">国家平台资源</h4>
              <div className="grid grid-cols-1 gap-2">
                {output.resources.map((res: any) => (
                  <Card key={res.id}>
                    <CardContent className="p-3">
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
    if (!output) {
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
                      setFeedback({ ...feedback, collaborator: collaboratorInput });
                      setCollaboratorInput('');
                      handleSubmitFeedback('collaborator');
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

  // 渲染评估分析员
  const renderEvaluator = () => {
    const output = agentOutputs.evaluator;
    if (!output) {
      return (
        <Card className="py-12 text-center">
          <CardContent>
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-amber-500" />
            <p>评估分析员正在设计评价方案...</p>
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
                <CardTitle>评估分析员</CardTitle>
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
              <div className="grid grid-cols-2 gap-3">
                {output.dimensionMapping.map((dim: any, i: number) => (
                  <Card key={i}>
                    <CardContent className="p-3">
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
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{rubric.dimensionId}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-4 gap-2">
                        {rubric.levels.map((level: any) => (
                          <div key={level.level} className="border rounded-lg p-2">
                            <Badge className="mb-2">{level.level}</Badge>
                            <p className="text-sm text-slate-600">{level.description}</p>
                            <p className="text-xs text-slate-400 mt-1">{level.criteria}</p>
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
          <CardContent className="py-6">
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
              <div className="flex gap-2">
                <Button variant="outline">
                  <Save className="w-4 h-4 mr-2" />
                  保存
                </Button>
                <Button variant="outline">
                  <Download className="w-4 h-4 mr-2" />
                  导出
                </Button>
              </div>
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
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge>{act.phase}</Badge>
                          <CardTitle className="text-base">{act.name}</CardTitle>
                        </div>
                        <span className="text-sm text-slate-500">{act.duration}分钟</span>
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
                  <div key={dim.dimension} className="flex items-center justify-between p-2 bg-slate-50 rounded">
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
