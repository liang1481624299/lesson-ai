// AI智能体服务，封装对后端API的调用
import { callLLM, getAgentPrompt, extractJsonFromResponse, invokeChromaQuery } from './chat';

// 智能体类型
export type AgentType = 'navigator' | 'designer' | 'collaborator' | 'evaluator' | 'collaboratorChat';

// 智能体响应接口
export interface AgentResponse {
  success: boolean;
  data?: any;
  error?: string;
}

// 调用智能体API
export const invokeAgent = async (
  agentType: AgentType,
  topic: string,
  context?: any,
  userMessage?: string
): Promise<AgentResponse> => {
  try {
    // 获取智能体提示词
    const prompt = getAgentPrompt(agentType, topic, context, userMessage);

    if (!prompt) {
      throw new Error(`未知的智能体类型: ${agentType}`);
    }

    // 调用LLM API
    const response = await callLLM('glm-4', [
      {
        role: 'user',
        content: prompt
      }
    ]);

    // 尝试解析JSON响应
    let parsedData: any;
    try {
      const jsonStr = extractJsonFromResponse(response);
      parsedData = JSON.parse(jsonStr);
    } catch (parseError) {
      // 如果解析失败，返回原始内容
      parsedData = response;
    }

    return {
      success: true,
      data: parsedData
    };
  } catch (error: any) {
    console.error(`调用${agentType}智能体失败:`, error);
    return {
      success: false,
      error: error.message || '未知错误'
    };
  }
};

// 调用导航员智能体（带知识图谱查询流程）
export const invokeNavigatorWithKG = async (
  topic: string
): Promise<AgentResponse> => {
  try {
    console.log('=== 导航员智能体流程开始 ===');
    console.log('主题:', topic);

    // Step 1: 使用 first prompt 生成问题列表
    console.log('\n[Step 1] 生成问题列表...');
    const firstPrompt = getAgentPrompt('chroma1', topic);
    const firstResponse = await callLLM('glm-4', [
      { role: 'user', content: firstPrompt }
    ]);

    let firstData: any = {};
    try {
      const jsonStr = extractJsonFromResponse(firstResponse);
      firstData = JSON.parse(jsonStr);
    } catch {
      console.error('解析first响应失败');
      return { success: false, error: '生成问题列表失败' };
    }

    const questions = firstData.questions || [];
    if (questions.length === 0) {
      console.error('未生成任何问题');
      return { success: false, error: '未生成任何问题' };
    }

    console.log(`生成了 ${questions.length} 个问题:`);
    questions.forEach((q: string, i: number) => console.log(`  ${i + 1}. ${q}`));

    // 保存AI返回的数据用于finalOutput
    const aiDrivingQuestion = firstData.drivingQuestion || '';
    const aiGradeSuggestions = firstData.gradeSuggestions || {};
    const aiKeyConcepts = firstData.keyConcepts || [];
    const aiSubjectConnections = firstData.subjectConnections || [];
    const aiTopicNode = firstData.topicNode || [];

    // Step 2: 调用知识图谱查询接口
    console.log('\n[Step 2] 查询知识图谱数据库...');
    const kgResult = await invokeChromaQuery(questions, 8);
    console.log(`查询到 ${kgResult.nodes.length} 个节点, ${kgResult.links.length} 条关系`);

    if (kgResult.nodes.length === 0) {
      console.log('知识图谱无数据，回退到正常流程');
      return invokeAgent('navigator', topic);
    }

    // Step 3: 使用 second prompt 判断相关度
    console.log('\n[Step 3] 判断知识图谱相关度...');
    const nodesJson = JSON.stringify(kgResult.nodes);
    const secondPrompt = getAgentPrompt('chroma2', topic, nodesJson);
    const secondResponse = await callLLM('glm-4', [
      { role: 'user', content: secondPrompt }
    ]);

    // 尝试解析相关度
    let relevance = 0;
    try {
      const cleanedResponse = secondResponse.trim();
      const match = cleanedResponse.match(/(\d+(?:\.\d+)?)\s*%?/);
      if (match) {
        relevance = parseFloat(match[1]);
        if (relevance > 100) relevance = 100;
      }
    } catch {
      console.error('解析相关度失败');
    }

    console.log(`知识图谱相关度: ${relevance}%`);

    // Step 4: 根据相关度决定使用哪种数据
    let finalOutput: any;

    if (relevance >= 90) {
      console.log('\n[Step 4a] 相关度>=90%，使用知识图谱数据');

      // 为知识图谱添加必要的基础节点和关系
      const outputNodes = [...kgResult.nodes];
      const outputLinks = [...kgResult.links];

      // 确保有Topic节点，如果没有则创建一个
      const hasTopicNode = outputNodes.some((n: any) => n.type === 'Topic' || n.type === 'Theme');
      if (!hasTopicNode) {
        // 优先使用AI返回的topicNode
        let topicLabel = '';
        let topicDesc = '';
        if (aiTopicNode.length >= 1) {
          topicLabel = aiTopicNode[0];
          topicDesc = aiTopicNode[1] || `以${topicLabel}为核心的跨学科教学主题`;
        } else {
          // 尝试从主题中提取关键词作为Topic
          const topicMatch = topic.match(/([^老师]+)老师/i) || topic.match(/^(.+?)(?:主题|备课)/i);
          topicLabel = topicMatch ? topicMatch[1].trim() : topic;
          topicDesc = `以${topicLabel}为核心的跨学科教学主题`;
        }
        outputNodes.unshift({
          id: `topic:${topicLabel}`,
          label: topicLabel,
          type: 'Topic',
          desc: topicDesc
        });

        // 添加Topic到Subject的连接
        const subjectNodes = outputNodes.filter((n: any) => n.type === 'Subject');
        subjectNodes.forEach((subject: any) => {
          outputLinks.push({
            source: `topic:${topicLabel}`,
            target: subject.id,
            type: 'COVERS'
          });
        });
      }

      finalOutput = {
        drivingQuestion: aiDrivingQuestion,
        gradeSuggestions: aiGradeSuggestions,
        keyConcepts: aiKeyConcepts.length > 0 ? aiKeyConcepts : kgResult.nodes
          .filter((n: any) => n.type === 'KnowledgePoint')
          .slice(0, 10)
          .map((n: any) => n.label),
        subjectConnections: aiSubjectConnections.length > 0 ? aiSubjectConnections : kgResult.nodes
          .filter((n: any) => n.type === 'Subject')
          .map((n: any) => ({
            subject: n.label,
            concepts: kgResult.nodes
              .filter((ln: any) =>
                ln.type === 'KnowledgePoint' &&
                kgResult.links.some((l: any) => l.source === ln.id && l.target === n.id)
              )
              .slice(0, 5)
              .map((ln: any) => ln.label)
          })),
        knowledgeGraph: {
          nodes: outputNodes,
          links: outputLinks
        },
        _kgSource: 'database',
        _kgRelevance: relevance
      };
    } else {
      console.log('\n[Step 4b] 相关度<90%，使用智能体生成的数据');
      // 回退到正常的导航员流程
      return invokeAgent('navigator', topic);
    }

    console.log('\n=== 导航员智能体流程完成 ===');
    return {
      success: true,
      data: finalOutput
    };
  } catch (error: any) {
    console.error('导航员智能体流程失败:', error);
    // 失败时回退到正常流程
    return invokeAgent('navigator', topic);
  }
};

// 保存备课方案
export const savePrepPlan = async (
  planData: any,
  sessionId: string
): Promise<{ success: boolean; planId?: string; message?: string }> => {
  try {
    const response = await fetch(`/api/plans?session_id=${sessionId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(planData),
    });

    if (!response.ok) {
      throw new Error('保存失败');
    }

    const result = await response.json();
    return {
      success: result.success || false,
      planId: result.planId,
      message: result.message
    };
  } catch (error: any) {
    console.error('保存备课方案失败:', error);
    return {
      success: false,
      message: error.message || '保存失败，请稍后重试'
    };
  }
};

// 更新备课方案
export const updatePrepPlan = async (
  planId: string,
  planData: any,
  sessionId: string
): Promise<{ planId?: string; success: boolean; message?: string }> => {
  try {
    const response = await fetch(`/api/plans/${planId}?session_id=${sessionId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(planData),
    });

    if (!response.ok) {
      throw new Error('更新失败');
    }

    const result = await response.json();
    return {
      success: result.success || false,
      message: result.message
    };
  } catch (error: any) {
    console.error('更新备课方案失败:', error);
    return {
      success: false,
      message: error.message || '更新失败，请稍后重试'
    };
  }
};