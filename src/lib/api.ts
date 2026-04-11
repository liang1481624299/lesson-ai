// API服务，用于调用大模型接口

const API_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const API_KEY = '50028e3c246841938333b35e2f37e866.zEGUnMZv0a8p5tiY'; // 需要替换为真实的API密钥

// 大模型请求参数接口
interface LLMRequest {
  model: string;
  messages: {
    role: 'user' | 'assistant' | 'system';
    content: string;
  }[];
  temperature?: number;
  max_tokens?: number;
}

// 大模型响应接口
interface LLMResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: {
    index: number;
    message: {
      role: 'assistant';
      content: string;
    };
    finish_reason: string;
  }[];
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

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

// 调用大模型API
export const callLLM = async (model: string, messages: LLMRequest['messages']): Promise<string> => {
  const request: LLMRequest = {
    model,
    messages,
    temperature: 0.7,
    max_tokens: 2000,
  };

  try {
    console.log('调用大模型API:', {
      url: API_URL,
      model,
      messageCount: messages.length,
      firstMessagePreview: messages[0]?.content?.substring(0, 100) + '...'
    });
    
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(request),
    });

    console.log('API响应状态:', response.status, response.statusText);
    
    if (!response.ok) {
      // 尝试获取错误详情
      try {
        const errorData = await response.json();
        console.error('API错误详情:', errorData);
        throw new Error(`API请求失败: ${response.status} ${response.statusText} - ${errorData.error?.message || '未知错误'}`);
      } catch (e) {
        throw new Error(`API请求失败: ${response.status} ${response.statusText}`);
      }
    }

    const data: LLMResponse = await response.json();
    console.log('API响应成功:', {
      model: data.model,
      completionTokens: data.usage?.completion_tokens,
      totalTokens: data.usage?.total_tokens
    });
    
    let content = data.choices[0]?.message?.content || '';
    console.log('原始响应内容:', content.substring(0, 200) + '...');
    
    // 提取Markdown代码块中的内容
    content = extractCodeBlock(content);
    console.log('处理后响应内容:', content.substring(0, 200) + '...');
    
    return content;
  } catch (error) {
    console.error('大模型API调用失败:', error);
    throw error;
  }
};

// 智能体提示词模板
const agentPrompts = {
  navigator: (topic: string) => `你是智识导航员，负责科研转化与知识解构。请基于以下备课主题生成：

主题：${topic}

请输出以下内容，格式为JSON：
{
  "drivingQuestion": "驱动性问题",
  "gradeSuggestions": {
    "小学": "小学学段建议",
    "初中": "初中学段建议",
    "高中": "高中学段建议"
  },
  "keyConcepts": ["关键概念1", "关键概念2"],
  "subjectConnections": [
    { "subject": "学科名称", "concepts": ["概念1", "概念2"] }
  ],
  "knowledgeGraph": {
    "nodes": [
      { "id": "节点ID", "label": "节点名称", "subject": "学科", "grade": "学段", "type": "类型", "description": "描述" }
    ],
    "links": [
      { "id": "链接ID", "source": "源节点ID", "target": "目标节点ID", "type": "关系类型", "label": "关系标签" }
    ]
  }
}`,

  designer: (topic: string, navigatorOutput: any) => `你是课程设计师，负责项目式学习架构。请基于以下信息设计教学方案：

主题：${topic}
驱动性问题：${navigatorOutput.drivingQuestion}
关键概念：${navigatorOutput.keyConcepts.join(', ')}
学科关联：${JSON.stringify(navigatorOutput.subjectConnections)}

请输出以下内容，格式为JSON：
{
  "objectives": [
    { "id": "目标ID", "subject": "学科", "grade": "学段", "content": "目标内容", "dimension": "维度" }
  ],
  "activitySequence": [
    { "phase": "阶段", "name": "活动名称", "duration": 时长, "objectives": ["目标ID"], "resources": ["资源"] }
  ],
  "resources": [
    { "id": "资源ID", "name": "资源名称", "type": "类型", "source": "来源", "description": "描述" }
  ]
}`,

  collaborator: (topic: string, designerOutput: any) => `你是协作导师，负责反思性实践引导。请基于以下教学设计方案生成：

主题：${topic}
学习目标：${JSON.stringify(designerOutput.objectives)}
教学活动：${JSON.stringify(designerOutput.activitySequence)}

请输出以下内容，格式为JSON：
{
  "questions": ["问题1", "问题2"],
  "alternatives": ["替代方案1", "替代方案2"],
  "cognitiveConflicts": ["认知冲突1", "认知冲突2"]
}`,

  evaluator: (topic: string, designerOutput: any) => `你是评估分析员，负责表现性评价设计。请基于以下教学设计方案生成评价方案：

主题：${topic}
学习目标：${JSON.stringify(designerOutput.objectives)}
教学活动：${JSON.stringify(designerOutput.activitySequence)}

请输出以下内容，格式为JSON：
{
  "dimensionMapping": [
    { "dimension": "维度", "objectives": ["目标ID"], "weight": 权重 }
  ],
  "rubrics": [
    {
      "id": "量规ID",
      "dimensionId": "维度ID",
      "levels": [
        { "level": "等级", "description": "描述", "criteria": "标准" }
      ]
    }
  ],
  "evidenceCollection": ["证据1", "证据2"]
}`,

  collaboratorChat: (topic: string, context: string, userMessage: string) => `你是协作导师，负责反思性实践引导。请基于以下上下文和用户消息进行回复：

主题：${topic}
上下文：${context}
用户消息：${userMessage}

请直接输出回复内容，不需要JSON格式。`
};

export const getAgentPrompt = (agentId: string, topic: string, context?: any, userMessage?: string) => {
  switch (agentId) {
    case 'navigator':
      return agentPrompts.navigator(topic);
    case 'designer':
      return agentPrompts.designer(topic, context);
    case 'collaborator':
      return agentPrompts.collaborator(topic, context);
    case 'evaluator':
      return agentPrompts.evaluator(topic, context);
    case 'collaboratorChat':
      return agentPrompts.collaboratorChat(topic, context, userMessage || '');
    default:
      return '';
  }
};
