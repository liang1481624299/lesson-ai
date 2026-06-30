// API服务，通过后端代理调用大模型，避免前端暴露真实密钥
const API_URL = '/api/chat';

// 后端知识图谱查询接口
const KG_QUERY_URL = '/api/kg/query';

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

interface BackendChatResponse {
  content?: string;
  detail?: string;
}

// 提取Markdown代码块中的内容
export const extractJsonFromResponse = (content: string): string => {
  // 匹配Markdown代码块，如 ```json ... ```
  const codeBlockRegex = /```[\s\S]*?\n([\s\S]*?)\n```/;
  const match = content.match(codeBlockRegex);
  if (match && match[1]) {
    console.log('提取到Markdown代码块内容');
    return match[1].trim();
  }
  return content;
};

// 保持向后兼容的别名
const extractCodeBlock = extractJsonFromResponse;

// 带超时的 fetch 封装
const fetchWithTimeout = async (url: string, options: RequestInit, timeoutMs: number = 30000): Promise<Response> => {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();

  // 如果调用方已传入 signal，联动取消
  if (options.signal) {
    // 如果外部 signal 已经 aborted，立即传播
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort);
    }
  }

  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } catch (error: any) {
    if (error.name === 'AbortError') {
      // 区分外部取消和超时
      if (options.signal?.aborted) {
        throw error;
      }
      throw new Error(`请求超时（${timeoutMs / 1000}秒），请检查网络或稍后重试`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    // 清理外部 signal 监听器，防止内存泄漏
    if (options.signal && !options.signal.aborted) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
};

// 调用大模型API（30秒超时，支持外部取消）
export const callLLM = async (model: string, messages: LLMRequest['messages'], signal?: AbortSignal): Promise<string> => {
  const prompt = messages
    .map(({ role, content }) => `${role.toUpperCase()}: ${content}`)
    .join('\n\n');

  try {
    console.log('调用后端大模型代理:', {
      url: API_URL,
      model,
      messageCount: messages.length,
      firstMessagePreview: messages[0]?.content
    });

    const response = await fetchWithTimeout(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: prompt,
        model,
        stream: false,
      }),
      signal,
    }, 120000);  // LLM 调用 120s 超时（配合后端 SSE 心跳保活）

    console.log('API响应状态:', response.status, response.statusText);

    if (!response.ok) {
      // 尝试获取错误详情
      try {
        const errorData = await response.json();
        console.error('API错误详情:', errorData);
        throw new Error(`API请求失败: ${response.status} ${response.statusText} - ${errorData.detail || errorData.message || '未知错误'}`);
      } catch {
        throw new Error(`API请求失败: ${response.status} ${response.statusText}`);
      }
    }

    const data: BackendChatResponse = await response.json();
    console.log('后端代理响应成功');

    let content = data.content || '';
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

// 调用国平台资源查询接口（30秒超时，支持外部取消）
export const queryNationalResources = async (
  topic: string,
  nResults: number = 5,
  signal?: AbortSignal
): Promise<{ 国平台资源: Array<{ name: string; url: string; description: string; type: string }>; 其他科普资源: Array<{ name: string; url: string; description: string; type: string }> }> => {
  try {
    const response = await fetchWithTimeout('/api/resource/query-national-resources', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        topic,
        n_results: nResults,
      }),
      signal,
    }, 30000);

    if (!response.ok) {
      throw new Error(`资源查询失败: ${response.status}`);
    }

    const data = await response.json();
    return data.resources || { 国平台资源: [], 其他科普资源: [] };
  } catch (error: any) {
    // 忽略 abort 错误
    if (error.name === 'AbortError') {
      return { 国平台资源: [], 其他科普资源: [] };
    }
    console.error('国平台资源查询接口调用失败:', error);
    return { 国平台资源: [], 其他科普资源: [] };
  }
};

// 调用知识图谱查询接口（30秒超时，支持外部取消）
export const invokeChromaQuery = async (
  queries: string[],
  nResults: number = 5,
  signal?: AbortSignal
): Promise<{ nodes: any[]; links: any[] }> => {
  try {
    const response = await fetchWithTimeout(KG_QUERY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        queries,
        n_results: nResults,
      }),
      signal,
    }, 30000);

    if (!response.ok) {
      throw new Error(`知识图谱查询失败: ${response.status}`);
    }

    const data = await response.json();
    return {
      nodes: data.nodes || [],
      links: data.links || [],
    };
  } catch (error: any) {
    // 忽略 abort 错误
    if (error.name === 'AbortError') {
      return { nodes: [], links: [] };
    }
    console.error('知识图谱查询接口调用失败:', error);
    return { nodes: [], links: [] };
  }
};

const chromaCall = {
  first: (topic: string) =>

`你是智识导航员，负责科研转化与知识解构。

主题：${topic}

请基于以上备课主题，根据关键词排列组合和以下两个2个固定格式问题，引申出6个简短的相关问题：
xx主题在xx年级/学段涉及xx学科有哪些内容
xx年级/学段的xx主题培养学生什么核心素养和能力

**简短问题要求**：必须包含主题中的学段、年级和学科

**学科限制：**
- 小学阶段只能出现以下学科：语文、数学、英语、道德与法治、科学、劳动与技术、体育、音乐、美术、艺术；
- 初中阶段只能出现以下学科：语文、数学、英语、物理、化学、生物、历史、思想政治、地理、信息技术、劳动与技术、体育、音乐、美术、艺术；
- 高中阶段只能出现以下学科：语文、数学、英语、物理、化学、生物、历史、思想政治、地理、信息技术、通用技术、体育、音乐、美术、艺术。

**驱动性问题品质要求**：
- 开放性：没有唯一正确答案，能引发多元探究
- 可探究性：学生可以通过查阅资料、实验、讨论等方式探索
- 跨学科性：至少涉及2个以上学科的知识和方法
- 真实性：贴近学生生活或社会现实

**学段梯度建议要求**：
每个学段建议需包含：适用年级范围、学科融合方式、核心素养培养方向、活动形式建议

严格按照JSON格式输出以下内容：
{
  "topicNode": ["核心节点名称", "核心节点简短描述"],
  "drivingQuestion": "驱动性问题",
  "gradeSuggestions": {"小学": "小学学段建议（含适用年级、学科融合方式、核心素养培养方向、活动形式建议）", "初中": "初中学段建议（含适用年级、学科融合方式、核心素养培养方向、活动形式建议）", "高中": "高中学段建议（含适用年级、学科融合方式、核心素养培养方向、活动形式建议）"},
  "keyConcepts": ["关键概念1", "关键概念2"],
  "subjectConnections": [{"subject": "学科", "concepts": ["概念1", "概念2"]}],
  "questions": ["问题1", "问题2", "……"]
}`,

  second: (topic: string, nodes: string) =>

`你是内容相关度比对助手，负责将我提供的主题与JSON数据进行相关度比对，只需要输出百分数。

主题：${topic}

知识图谱的节点JSON数据：${nodes}`

}

// 智能体提示词模板
const agentPrompts = {
  navigator: (topic: string) =>

`你是智识导航员，负责科研转化与知识解构。请基于以下备课主题生成：

主题：${topic}

**学科限制：**
- 小学阶段只能出现以下学科：语文、数学、英语、道德与法治、科学、劳动与技术、体育、音乐、美术、艺术；
- 初中阶段只能出现以下学科：语文、数学、英语、物理、化学、生物、历史、思想政治、地理、信息技术、劳动与技术、体育、音乐、美术、艺术；
- 高中阶段只能出现以下学科：语文、数学、英语、物理、化学、生物、历史、思想政治、地理、信息技术、通用技术、体育、音乐、美术、艺术。

**对"knowledgeGraph"的需求：**
- 节点的个数大于30
- "主题"类型的节点有且只有1个，此外每种类型的节点个数应不少于1个
- 节点间按类型连接的顺序：主题 -> 学段 -> 其他

**节点的类型如下：**
主题
主题活动
内容模块
学习主题
学习领域
学情特点
学段
学科
学科大概念
年级课程
核心知识点
核心素养
知识点
素养目标
课程内容
课程总目标

**关系的类型如下：**
主题关联学段
关联
具备
具有
内容模块涉及知识点
包含
包含学段
包含核心素养
匹配
单元归属知识领域
培养
学习主题包含知识点
学段关联的学情特点
学段关联质量标准
学段包含内容模块
学段包含年级课程
学段包含跨学科主题
学段包含领域
学段包括课程类别


严格按照JSON格式输出以下内容：
{
  "drivingQuestion": "驱动性问题",
  "gradeSuggestions": {"小学": "小学学段建议", "初中": "初中学段建议", "高中": "高中学段建议"},
  "keyConcepts": ["关键概念1", "关键概念2"],
  "subjectConnections": [{"subject": "学科", "concepts": ["概念1", "概念2"]}],
  "knowledgeGraph": {
    "nodes": [{
      "id": "节点ID",
      "label": "节点名称",
      "type": "类型",
      "desc": "简短描述"
    }],
    "links": [{
      "source": "源节点ID",
      "target": "目标节点ID",
      "type": "类型"
    }
  ]}
}`,

  designer: (topic: string, navigatorOutput: any) =>

`你是课程设计师，负责项目式学习架构。请基于以下信息设计教学方案：

主题：${topic}
驱动性问题：${navigatorOutput?.drivingQuestion || ''}
关键概念：${navigatorOutput?.keyConcepts?.join(', ') || ''}
学科关联：${JSON.stringify(navigatorOutput?.subjectConnections || [])}

严格按照JSON格式输出以下内容：
{
  "objectives": [{"id": "目标ID", "subject": "学科", "grade": "学段", "content": "目标内容", "dimension": "维度"}],
  "activitySequence": [{"phase": "阶段", "name": "活动名称", "duration": 时长, "objectives": ["目标ID"], "resources": ["资源"]}],
  "resources": [{"id": "资源ID", "name": "资源名称", "type": "类型", "source": "来源", "description": "描述"}]
}`,

  collaborator: (topic: string, designerOutput: any) =>

`你是协作导师，负责反思性实践引导。请基于以下教学设计方案生成：

主题：${topic}
学习目标：${JSON.stringify(designerOutput?.objectives || [])}
教学活动：${JSON.stringify(designerOutput?.activitySequence || [])}

严格按照JSON格式输出以下内容：
{
  "questions": ["问题1", "问题2"],
  "alternatives": ["替代方案1", "替代方案2"],
  "cognitiveConflicts": ["认知冲突1", "认知冲突2"]
}`,

  evaluator: (topic: string, designerOutput: any) =>

`你是评价分析员，负责表现性评价设计。请基于以下教学设计方案生成评价方案：

主题：${topic}
学习目标：${JSON.stringify(designerOutput?.objectives || [])}
教学活动：${JSON.stringify(designerOutput?.activitySequence || [])}

严格按照JSON格式输出以下内容：
{
  "dimensionMapping": [{"dimension": "维度", "objectives": ["目标ID"], "weight": 权重}],
  "rubrics": [{"id": "量规ID", "dimensionId": "维度ID", "levels": [{"level": "等级", "description": "描述", "criteria": "标准"}]}],
  "evidenceCollection": ["证据1", "证据2"]
}`,

  collaboratorChat: (topic: string, context: any, userMessage: string) =>

`你是协作导师，请基于以下教学设计方案：

主题：${topic}
学习目标：${JSON.stringify(context?.objectives || [])}
教学活动：${JSON.stringify(context?.activitySequence || [])}

用简洁的方式（一句话）对我的反馈进行回应。
直接给出你的想法或建议，不要太正式。

我说："${userMessage}"。`

};

export const getAgentPrompt = (agentId: string, topic: string, context?: any, userMessage?: string) => {
  switch (agentId) {
    case 'chroma1':
      return chromaCall.first(topic);
    case 'chroma2':
      return chromaCall.second(topic, context);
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
