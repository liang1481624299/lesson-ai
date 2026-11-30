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
  userMessage?: string,
  signal?: AbortSignal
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
    ], signal);

    // 尝试解析JSON响应
    let parsedData: any;
    try {
      const jsonStr = extractJsonFromResponse(response);
      parsedData = JSON.parse(jsonStr);
    } catch {
      // 如果解析失败，返回原始内容
      parsedData = response;
    }

    return {
      success: true,
      data: parsedData
    };
  } catch (error: any) {
    // AbortError 是正常的取消行为，不记录为错误
    if (error.name !== 'AbortError') {
      console.error(`调用${agentType}智能体失败:`, error);
    }
    return {
      success: false,
      error: error.message || '未知错误'
    };
  }
};

// 调用导航员智能体（带知识图谱查询流程）
export const invokeNavigatorWithKG = async (
  topic: string,
  signal?: AbortSignal
): Promise<AgentResponse> => {
  try {
    console.log('=== 导航员智能体流程开始 ===');
    console.log('主题:', topic);

    // Step 1: 使用 first prompt 生成问题列表
    console.log('\n[Step 1] 生成问题列表...');
    const firstPrompt = getAgentPrompt('chroma1', topic);
    const firstResponse = await callLLM('glm-4', [
      { role: 'user', content: firstPrompt }
    ], signal);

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

    // Step 2: 调用知识图谱查询接口（失败时直接降级到纯 LLM 模式）
    console.log('\n[Step 2] 查询知识图谱数据库...');
    let kgResult: { nodes: any[]; links: any[] };
    try {
      kgResult = await invokeChromaQuery(questions, 5, signal);
      console.log(`查询到 ${kgResult.nodes.length} 个节点, ${kgResult.links.length} 条关系`);
    } catch (kgError: any) {
      // KG 查询异常（网络错误等），直接降级
      console.warn('知识图谱查询异常，降级到纯 LLM 模式:', kgError.message);
      return invokeAgent('navigator', topic, undefined, undefined, signal);
    }

    if (kgResult.nodes.length === 0) {
      console.log('知识图谱无数据，回退到正常流程');
      return invokeAgent('navigator', topic, undefined, undefined, signal);
    }

    // Step 3: 直接使用 KG 数据（跳过相关度检查 — 比赛演示方案 C）
    // 只要 KG 查询到节点就直接使用，避免 chroma2 相关度判断导致不必要的回退
    console.log('\n[Step 3] 跳过相关度检查，直接使用知识图谱数据');

    // Step 4: 使用知识图谱数据构建输出
    let finalOutput: any;

    {
      console.log('\n[Step 4] 使用知识图谱数据');

      // 为知识图谱添加必要的基础节点和关系
      const outputNodes = [...kgResult.nodes];
      const outputLinks = [...kgResult.links];

      // 兼容旧数据：如果后端返回了英文类型，统一改为中文类型
      outputNodes.forEach((node: any) => {
        if (node.type === 'Topic' || node.type === 'Theme') {
          node.type = '主题';
        }
        if (node.type === 'Subject') {
          node.type = '学科';
        }
      });

      // 确保有中文“主题”节点，并联通所有“学科”节点
      let topicNode = outputNodes.find((n: any) => n.type === '主题');
      if (!topicNode) {
        let topicLabel = '';
        let topicDesc = '';
        if (aiTopicNode.length >= 1) {
          topicLabel = aiTopicNode[0];
          topicDesc = aiTopicNode[1] || `以${topicLabel}为核心的跨学科教学主题`;
        } else {
          const topicMatch = topic.match(/([^老师]+)老师/i) || topic.match(/^(.+?)(?:主题|备课)/i);
          topicLabel = topicMatch ? topicMatch[1].trim() : topic;
          topicDesc = `以${topicLabel}为核心的跨学科教学主题`;
        }

        topicNode = {
          id: `topic:${topicLabel}`,
          label: topicLabel,
          type: '主题',
          desc: topicDesc
        };
        outputNodes.unshift(topicNode);
      }

      const subjectNodes = outputNodes.filter((n: any) => n.type === '学科');
      subjectNodes.forEach((subject: any) => {
        const hasTopicSubjectLink = outputLinks.some((link: any) => (
          link.source === topicNode.id &&
          link.target === subject.id
        ));
        if (!hasTopicSubjectLink) {
          outputLinks.push({
            id: `${topicNode.id}->${subject.id}:涉及`,
            source: topicNode.id,
            target: subject.id,
            type: '涉及',
            label: '涉及'
          });
        }
      });

      finalOutput = {
        drivingQuestion: aiDrivingQuestion,
        gradeSuggestions: aiGradeSuggestions,
        keyConcepts: aiKeyConcepts.length > 0 ? aiKeyConcepts : outputNodes
          .filter((n: any) => n.type === '知识点' || n.type === '核心知识点')
          .slice(0, 10)
          .map((n: any) => n.label),
        subjectConnections: aiSubjectConnections.length > 0 ? aiSubjectConnections : outputNodes
          .filter((n: any) => n.type === '学科')
          .map((n: any) => ({
            subject: n.label,
            concepts: outputNodes
              .filter((ln: any) =>
                (ln.type === '知识点' || ln.type === '核心知识点') &&
                outputLinks.some((l: any) => l.source === ln.id && l.target === n.id)
              )
              .slice(0, 5)
              .map((ln: any) => ln.label)
          })),
        knowledgeGraph: {
          nodes: outputNodes,
          links: outputLinks
        },
        _kgSource: 'database'
      };
    }

    console.log('\n=== 导航员智能体流程完成 ===');
    return {
      success: true,
      data: finalOutput
    };
  } catch (error: any) {
    // AbortError 是正常的取消行为，不记录为错误
    if (error.name !== 'AbortError') {
      console.error('导航员智能体流程失败:', error);
    }
    // 失败时回退到正常流程
    return invokeAgent('navigator', topic, undefined, undefined, signal);
  }
};

// 保存备课方案（30秒超时）
export const savePrepPlan = async (
  planData: any,
  sessionId: string,
  signal?: AbortSignal
): Promise<{ success: boolean; planId?: string; message?: string }> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    // 联动外部 signal
    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }

    try {
      const response = await fetch(`/api/plans?session_id=${sessionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(planData),
        signal: controller.signal,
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
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error: any) {
    if (error.name === 'AbortError') {
      return { success: false, message: '保存超时，请稍后重试' };
    }
    console.error('保存备课方案失败:', error);
    return {
      success: false,
      message: error.message || '保存失败，请稍后重试'
    };
  }
};

// 更新备课方案（30秒超时）
export const updatePrepPlan = async (
  planId: string,
  planData: any,
  sessionId: string,
  signal?: AbortSignal
): Promise<{ planId?: string; success: boolean; message?: string }> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    // 联动外部 signal
    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }

    try {
      const response = await fetch(`/api/plans/${planId}?session_id=${sessionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(planData),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error('更新失败');
      }

      const result = await response.json();
      return {
        success: result.success || false,
        message: result.message
      };
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error: any) {
    if (error.name === 'AbortError') {
      return { success: false, message: '更新超时，请稍后重试' };
    }
    console.error('更新备课方案失败:', error);
    return {
      success: false,
      message: error.message || '更新失败，请稍后重试'
    };
  }
};
