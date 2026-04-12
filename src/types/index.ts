// 用户类型
export interface User {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  is_admin?: number; // 0 = 非管理员, 1 = 管理员
}

// 案例主题
export interface CaseTheme {
  id: string;
  name: string;
  icon: string;
  color: string;
  caseCount: number;
}

// 教学案例
export interface TeachingCase {
  id: string;
  themeId: string;
  title: string;
  grade: '小学' | '初中' | '高中';
  subjects: string[];
  content: CaseContent;
  author: string;
  createdAt: string;
  updatedAt: string;
  views: number;
  likes: number;
  comments: Comment[];
}

// 案例内容
export interface CaseContent {
  background: string;
  objectives: string[];
  activities: Activity[];
  resources: string[];
  evaluation: string;
  reflection: string;
}

// 教学活动
export interface Activity {
  id: string;
  name: string;
  duration: number;
  description: string;
  steps: string[];
}

// 评论
export interface Comment {
  id: string;
  author: string;
  content: string;
  createdAt: string;
  replies?: Comment[];
}

// 知识图谱节点
export interface KnowledgeNode {
  id: string;
  label: string;
  subject: string;
  grade: string;
  type: 'concept' | 'skill' | 'standard' | 'objective';
  description?: string;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

// 知识图谱连线
export interface KnowledgeLink {
  id: string;
  source: string | KnowledgeNode;
  target: string | KnowledgeNode;
  type: 'prerequisite' | 'related' | 'leads_to';
  label?: string;
}

// 知识图谱
export interface KnowledgeGraph {
  nodes: KnowledgeNode[];
  links: KnowledgeLink[];
}

// 智能体类型
export interface Agent {
  id: string;
  name: string;
  role: string;
  description: string;
  functions: string[];
  icon: string;
  color: string;
  status: 'pending' | 'active' | 'completed';
}

// 备课会话
export interface PrepSession {
  id: string;
  topic: string;
  currentAgentIndex: number;
  agents: AgentState[];
  messages: AgentMessage[];
  finalOutput?: TeachingDesign;
  createdAt: string;
  updatedAt: string;
}

// 智能体状态
export interface AgentState {
  agentId: string;
  status: 'pending' | 'active' | 'completed';
  output?: any;
  userFeedback?: string;
}

// 智能体消息
export interface AgentMessage {
  id: string;
  agentId: string;
  type: 'system' | 'output' | 'feedback' | 'final';
  content: string;
  data?: any;
  timestamp: string;
}

// 教学设计
export interface TeachingDesign {
  topic: string;
  drivingQuestion: string;
  knowledgeGraph: KnowledgeGraph;
  objectives: LearningObjective[];
  activities: TeachingActivity[];
  resources: Resource[];
  evaluation: EvaluationPlan;
  gradeLevel: string;
  subjects: string[];
}

// 学习目标
export interface LearningObjective {
  id: string;
  subject: string;
  grade: string;
  content: string;
  dimension: '知识' | '能力' | '素养';
}

// 教学活动
export interface TeachingActivity {
  id: string;
  name: string;
  phase: '导入' | '探究' | '实践' | '总结';
  duration: number;
  description: string;
  objectives: string[];
  resources: string[];
  steps: string[];
}

// 教学资源
export interface Resource {
  id: string;
  name: string;
  type: '视频' | '文档' | '工具' | '平台';
  source: string;
  url?: string;
  description: string;
}

// 评价方案
export interface EvaluationPlan {
  dimensions: EvaluationDimension[];
  rubrics: Rubric[];
  evidenceCollection: string[];
}

// 评价维度
export interface EvaluationDimension {
  id: string;
  name: string;
  description: string;
  weight: number;
}

// 评价量规
export interface Rubric {
  id: string;
  dimensionId: string;
  levels: {
    level: string;
    description: string;
    criteria: string;
  }[];
}

// 导航状态
export type NavSection = 'cases' | 'prep';

// 备课流程步骤
export type PrepStep = 'start' | 'navigator' | 'designer' | 'collaborator' | 'evaluator' | 'end';
