// 智能体类型定义

export interface Agent {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  status: 'idle' | 'processing' | 'completed' | 'error';
}

export interface AgentMessage {
  id: string;
  agentId: string;
  type: 'input' | 'output' | 'system';
  content: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

// 知识图谱相关类型
export interface KnowledgeNode {
  id: string;
  label: string;
  type: 'concept' | 'subconcept' | 'skill' | 'difficulty' | 'relation';
  description?: string;
  level?: number;
  importance?: number;
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

export interface KnowledgeLink {
  id: string;
  source: string | KnowledgeNode;
  target: string | KnowledgeNode;
  type: 'prerequisite' | 'related' | 'contains' | 'leads_to';
  strength?: number;
  label?: string;
}

export interface KnowledgeGraph {
  nodes: KnowledgeNode[];
  links: KnowledgeLink[];
}

// 智能体输出数据类型
export interface DecompositionOutput {
  problemStatement: string;
  knowledgeGraph: KnowledgeGraph;
  keyConcepts: string[];
  difficultyPoints: string[];
}

export interface TeachingAnalysisOutput {
  learningObjectives: string[];
  prerequisiteKnowledge: string[];
  commonMisconceptions: string[];
  teachingStrategies: string[];
}

export interface TeachingDesignOutput {
  lessonPlan: {
    phase: string;
    duration: number;
    activities: string[];
  }[];
  materials: string[];
  assessments: string[];
}

export interface ReflectionOutput {
  effectiveness: string;
  improvements: string[];
  studentFeedback: string;
  nextSteps: string[];
}

// 工作流状态
export interface WorkflowState {
  currentAgent: string | null;
  completedAgents: string[];
  agentData: Record<string, any>;
  messages: AgentMessage[];
}
