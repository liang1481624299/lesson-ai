import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, Trash2, Eye, Calendar, BookOpen, Sparkles, Play, Download } from 'lucide-react';
import { toast } from 'sonner';
import { getSession } from '@/lib/session';

// 阶段名称映射
const STEP_NAMES: Record<string, string> = {
  'start': '开始',
  'navigator': '知识导航员',
  'designer': '课程设计师',
  'collaborator': '协作导师',
  'evaluator': '评价分析员',
  'end': '完成'
};

// 阶段颜色映射
const STEP_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  'start': { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  'navigator': { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  'designer': { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  'collaborator': { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  'evaluator': { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  'end': { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200' }
};

// 备课方案类型
type PrepPlan = {
  _id: string;
  title: string;
  topic: string;
  content: any;
  user_id: string;
  current_step?: string;
  created_at: string;
  updated_at: string;
};

// 获取阶段显示名称
const getStepDisplayName = (step: string | undefined): string => {
  if (!step) return '未指定';
  return STEP_NAMES[step] || step;
};

// 获取阶段颜色配置
const getStepColorConfig = (step: string | undefined) => {
  if (!step) return { bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' };
  return STEP_COLORS[step] || { bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' };
};

// 判断方案是否完成
const isPlanCompleted = (plan: PrepPlan): boolean => {
  return plan.current_step === 'end' && plan.content?.finalDesign != null;
};

// 限制标题字数
const truncateTitle = (title: string, maxLength: number = 14): string => {
  if (!title) return '';
  if (title.length <= maxLength) return title;
  return title.substring(0, maxLength) + '...';
};

// 继续备课
const handleContinuePrep = (plan: PrepPlan) => {
  try {
    // 将方案状态保存到 localStorage
    const prepState: any = {
      currentStep: plan.current_step as any || 'start',
      topic: plan.topic,
      agentOutputs: plan.content?.agentOutputs || {},
      feedback: {},
      collaboratorMessages: plan.content?.conversationHistory || [],
      finalDesign: plan.content?.finalDesign || null,
    };

    localStorage.setItem('crossDisciplinaryPrepState', JSON.stringify(prepState));

    localStorage.setItem('appActiveSection', 'prep');

    // 保存侧边栏收起标志
    localStorage.setItem('collapseSidebar', 'true');

    // 跳转到备课页面并传递方案ID
    window.location.href = `/prep?planId=${plan._id}`;
  } catch (error) {
    console.error('继续备课失败:', error);
    toast.error('继续备课失败，请稍后重试');
  }
};

// 导出备课方案
// @ts-nocheck
const handleExportPlan = (plan: PrepPlan) => {
  try {
    const finalDesign = plan.content?.finalDesign;
    const navigatorOutput = plan.content?.agentOutputs?.navigator;
    const collaboratorOutput = plan.content?.agentOutputs?.collaborator;
    const evaluatorOutput = plan.content?.agentOutputs?.evaluator;

    const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${plan.title || '备课方案'}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', 'Hiragino Sans GB', Arial, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; padding: 20px; }
    .container { max-width: 1200px; margin: 0 auto; background: white; border-radius: 20px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); overflow: hidden; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px; text-align: center; }
    .header h1 { font-size: 2.5em; margin-bottom: 10px; }
    .header .meta { opacity: 0.9; font-size: 0.95em; }
    .content { padding: 40px; }
    .section { margin-bottom: 40px; }
    .section h2 { color: #667eea; font-size: 1.8em; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 3px solid #667eea; }
    .info-card { background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); padding: 20px; border-radius: 12px; margin-bottom: 20px; }
    .info-card h3 { color: #667eea; margin-bottom: 15px; font-size: 1.2em; }
    .info-card p { color: #444; line-height: 1.8; }
    .objectives-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 15px; }
    .objective-card { background: #f0f9ff; padding: 15px; border-radius: 10px; border-left: 4px solid #667eea; }
    .objective-card strong { color: #667eea; }
    .objective-card p { color: #333; margin-top: 5px; }
    .activities-list { background: #f0fdf4; padding: 20px; border-radius: 12px; }
    .activity-item { padding: 15px 0; border-bottom: 1px solid #d1d5db; }
    .activity-item:last-child { border-bottom: none; }
    .activity-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .activity-phase { background: #10b981; color: white; padding: 4px 12px; border-radius: 12px; font-size: 0.85em; }
    .activity-duration { color: #666; font-size: 0.9em; }
    .rubrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 15px; }
    .rubric-card { background: #fef3c7; padding: 15px; border-radius: 10px; }
    .rubric-card h4 { color: #d97706; margin-bottom: 10px; }
    .rubric-level { display: inline-block; padding: 4px 10px; border-radius: 8px; margin: 3px; font-size: 0.8em; }
    .rubric-level.excellent { background: #10b981; color: white; }
    .rubric-level.good { background: #3b82f6; color: white; }
    .rubric-level.pass { background: #f59e0b; color: white; }
    .rubric-level.fail { background: #ef4444; color: white; }
    .evidence-section { background: #f5f3ff; padding: 20px; border-radius: 12px; margin-top: 20px; }
    .evidence-section h3 { color: #7c3aed; margin-bottom: 15px; }
    .evidence-item { display: inline-block; background: #7c3aed; color: white; padding: 6px 14px; border-radius: 20px; margin: 5px; font-size: 0.9em; }
    .footer { background: #f8fafc; padding: 20px; text-align: center; color: #666; font-size: 0.9em; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📚 ${plan.title || '备课方案'}</h1>
      <div class="meta">
        <p>📅 创建时间：${new Date(plan.created_at).toLocaleString('zh-CN')}</p>
        <p>📖 主题：${plan.topic || '未指定'}</p>
        <p>✅ 状态：已完成</p>
      </div>
    </div>

    <div class="content">
      ${navigatorOutput?.drivingQuestion ? `
      <div class="section">
        <h2>🎯 驱动性问题</h2>
        <div class="info-card">
          <p>${navigatorOutput.drivingQuestion}</p>
        </div>
      </div>
      ` : ''}

      ${finalDesign ? `
      <div class="section">
        <h2>📋 教学设计方案</h2>

        ${finalDesign.objectives && finalDesign.objectives.length > 0 ? `
        <h3 style="color: #333; margin-bottom: 15px;">🎯 学习目标</h3>
        <div class="objectives-grid">
          ${finalDesign.objectives.map((obj: any) => `
            <div class="objective-card">
              <strong>【${obj.subject || '通用'} · ${obj.grade || '未知学段'}】</strong>
              <p>${obj.content || '未指定'}</p>
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${finalDesign.activitySequence && finalDesign.activitySequence.length > 0 ? `
        <h3 style="color: #333; margin: 25px 0 15px;">🚀 教学活动</h3>
        <div class="activities-list">
          ${finalDesign.activitySequence.map((act: any, idx: number) => `
            <div class="activity-item">
              <div class="activity-header">
                <span class="activity-phase">${act.phase || '第' + (idx + 1) + '阶段'}</span>
                <span class="activity-duration">⏱️ ${act.duration || 0} 分钟</span>
              </div>
              <p style="color: #333; margin-top: 5px;">� ${act.name || '未命名活动'}</p>
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${finalDesign.resources && finalDesign.resources.length > 0 ? `
        <div class="info-card" style="margin-top: 20px; background: linear-gradient(135deg, #e0e7ff 0%, #c7d2fe 100%);">
          <h3>📚 教学资源</h3>
          <p>${finalDesign.resources.map((r: any) => r.name || r).join('、') || '未指定'}</p>
        </div>
        ` : ''}
      </div>
      ` : ''}

      ${collaboratorOutput ? `
      <div class="section">
        <h2>💭 协作建议</h2>
        <div class="info-card">
          ${collaboratorOutput.questions && collaboratorOutput.questions.length > 0 ? `
          <h3>❓ 反思问题</h3>
          <p>${collaboratorOutput.questions.join('、')}</p>
          ` : ''}
          ${collaboratorOutput.alternatives && collaboratorOutput.alternatives.length > 0 ? `
          <h3 style="margin-top: 15px;">💡 替代方案</h3>
          <p>${collaboratorOutput.alternatives.join('、')}</p>
          ` : ''}
          ${collaboratorOutput.cognitiveConflicts && collaboratorOutput.cognitiveConflicts.length > 0 ? `
          <h3 style="margin-top: 15px;">⚡ 认知冲突</h3>
          <p>${collaboratorOutput.cognitiveConflicts.join('、')}</p>
          ` : ''}
        </div>
      </div>
      ` : ''}

      ${evaluatorOutput ? `
      <div class="section">
        <h2>📊 评价方案</h2>

        ${evaluatorOutput.dimensionMapping && evaluatorOutput.dimensionMapping.length > 0 ? `
        <div class="info-card">
          <h3>📐 评价维度</h3>
          <p>${evaluatorOutput.dimensionMapping.map((d: any) => `${d.dimension} (权重: ${Math.round((d.weight || 0) * 100)}%)`).join('、')}</p>
        </div>
        ` : ''}

        ${evaluatorOutput.rubrics && evaluatorOutput.rubrics.length > 0 ? `
        <h3 style="color: #333; margin-bottom: 15px;">📏 评价量规</h3>
        <div class="rubrics-grid">
          ${evaluatorOutput.rubrics.map((rubric: any, idx: number) => `
            <div class="rubric-card">
              <h4>${rubric.dimensionId || '维度' + (idx + 1)}</h4>
              ${rubric.levels ? rubric.levels.map((level: any) => `
                <span class="rubric-level ${level.level === '优秀' ? 'excellent' : level.level === '良好' ? 'good' : level.level === '合格' ? 'pass' : 'fail'}">
                  ${level.level}
                </span>
              `).join('') : ''}
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${evaluatorOutput.evidenceCollection && evaluatorOutput.evidenceCollection.length > 0 ? `
        <div class="evidence-section">
          <h3>📋 证据收集</h3>
          ${evaluatorOutput.evidenceCollection.map((e: any) => `<span class="evidence-item">${e}</span>`).join('')}
        </div>
        ` : ''}
      </div>
      ` : ''}
    </div>

    <div class="footer">
      <p>该备课方案由跨学科备课系统生成 | 导出时间：${new Date().toLocaleString('zh-CN')}</p>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${plan.title || '备课方案'}_${new Date().toISOString().split('T')[0]}.html`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);

    toast.success('备课方案导出成功');
  } catch (error) {
    console.error('导出备课方案失败:', error);
    toast.error('导出失败，请稍后重试');
  }
};

export const MyPrepPlans: React.FC = () => {
  const [plans, setPlans] = useState<PrepPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  // 获取备课方案列表（15秒超时）
  const fetchPlans = async () => {
    // 从 session 获取用户 ID
    const session = getSession();
    if (!session) {
      toast.error('用户未登录，请先登录');
      setIsLoading(false);
      return;
    }

    const userId = session.userId;

    setIsLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      // 调用后端 API 获取备课方案列表
      const response = await fetch(`/api/plans?user_id=${userId}&session_id=${session.sessionId}`, {
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error('获取备课方案失败');
      }

      const result = await response.json();
      if (result.success) {
        setPlans(result.plans);
      } else {
        toast.error('获取备课方案失败：' + (result.message || '未知错误'));
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.warn('获取备课方案超时');
        toast.error('获取备课方案超时，请检查网络后刷新重试');
      } else {
        console.error('获取备课方案失败:', error);
        toast.error('获取备课方案失败，请稍后重试');
      }
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  // 删除备课方案
  const handleDeletePlan = async (planId: string) => {
    if (!confirm('确定要删除这个备课方案吗？')) {
      return;
    }

    // 从 session 获取用户 ID
    const session = getSession();
    if (!session) {
      toast.error('用户未登录，请先登录');
      return;
    }

    setIsDeleting(planId);
    try {
      // 调用后端 API 删除备课方案
      const response = await fetch(`/api/plans/${planId}?session_id=${session.sessionId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('删除失败');
      }

      const result = await response.json();
      if (result.success) {
        toast.success('备课方案删除成功');
        // 重新获取备课方案列表
        fetchPlans();
      } else {
        toast.error('删除失败：' + (result.message || '未知错误'));
      }
    } catch (error) {
      console.error('删除备课方案失败:', error);
      toast.error('删除失败，请稍后重试');
    } finally {
      setIsDeleting(null);
    }
  };

  // 查看备课方案详情（在新窗口中打开HTML）
  const handleViewPlan = (plan: PrepPlan) => {
    try {
      const finalDesign = plan.content?.finalDesign;
      const navigatorOutput = plan.content?.agentOutputs?.navigator;
      const collaboratorOutput = plan.content?.agentOutputs?.collaborator;
      const evaluatorOutput = plan.content?.agentOutputs?.evaluator;

      const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${plan.title || '备课方案'}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', 'Hiragino Sans GB', Arial, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; padding: 20px; }
    .container { max-width: 1200px; margin: 0 auto; background: white; border-radius: 20px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); overflow: hidden; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px; text-align: center; }
    .header h1 { font-size: 2.5em; margin-bottom: 10px; }
    .header .meta { opacity: 0.9; font-size: 0.95em; }
    .content { padding: 40px; }
    .section { margin-bottom: 40px; }
    .section h2 { color: #667eea; font-size: 1.8em; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 3px solid #667eea; }
    .info-card { background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); padding: 20px; border-radius: 12px; margin-bottom: 20px; }
    .info-card h3 { color: #667eea; margin-bottom: 15px; font-size: 1.2em; }
    .info-card p { color: #444; line-height: 1.8; }
    .objectives-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 15px; }
    .objective-card { background: #f0f9ff; padding: 15px; border-radius: 10px; border-left: 4px solid #667eea; }
    .objective-card strong { color: #667eea; }
    .objective-card p { color: #333; margin-top: 5px; }
    .activities-list { background: #f0fdf4; padding: 20px; border-radius: 12px; }
    .activity-item { padding: 15px 0; border-bottom: 1px solid #d1d5db; }
    .activity-item:last-child { border-bottom: none; }
    .activity-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .activity-phase { background: #10b981; color: white; padding: 4px 12px; border-radius: 12px; font-size: 0.85em; }
    .activity-duration { color: #666; font-size: 0.9em; }
    .rubrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 15px; }
    .rubric-card { background: #fef3c7; padding: 15px; border-radius: 10px; }
    .rubric-card h4 { color: #d97706; margin-bottom: 10px; }
    .rubric-level { display: inline-block; padding: 4px 10px; border-radius: 8px; margin: 3px; font-size: 0.8em; }
    .rubric-level.excellent { background: #10b981; color: white; }
    .rubric-level.good { background: #3b82f6; color: white; }
    .rubric-level.pass { background: #f59e0b; color: white; }
    .rubric-level.fail { background: #ef4444; color: white; }
    .evidence-section { background: #f5f3ff; padding: 20px; border-radius: 12px; margin-top: 20px; }
    .evidence-section h3 { color: #7c3aed; margin-bottom: 15px; }
    .evidence-item { display: inline-block; background: #7c3aed; color: white; padding: 6px 14px; border-radius: 20px; margin: 5px; font-size: 0.9em; }
    .footer { background: #f8fafc; padding: 20px; text-align: center; color: #666; font-size: 0.9em; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📚 ${plan.title || '备课方案'}</h1>
      <div class="meta">
        <p>📅 创建时间：${new Date(plan.created_at).toLocaleString('zh-CN')}</p>
        <p>📖 主题：${plan.topic || '未指定'}</p>
        <p>✅ 状态：已完成</p>
      </div>
    </div>

    <div class="content">
      ${navigatorOutput?.drivingQuestion ? `
      <div class="section">
        <h2>🎯 驱动性问题</h2>
        <div class="info-card">
          <p>${navigatorOutput.drivingQuestion}</p>
        </div>
      </div>
      ` : ''}

      ${finalDesign ? `
      <div class="section">
        <h2>📋 教学设计方案</h2>

        ${finalDesign.objectives && finalDesign.objectives.length > 0 ? `
        <h3 style="color: #333; margin-bottom: 15px;">🎯 学习目标</h3>
        <div class="objectives-grid">
          ${finalDesign.objectives.map((obj: any) => `
            <div class="objective-card">
              <strong>【${obj.subject || '通用'} · ${obj.grade || '未知学段'}】</strong>
              <p>${obj.content || '未指定'}</p>
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${finalDesign.activities && finalDesign.activities.length > 0 ? `
        <h3 style="color: #333; margin: 25px 0 15px;">🚀 教学活动</h3>
        <div class="activities-list">
          ${finalDesign.activities.map((act: any, idx: number) => `
            <div class="activity-item">
              <div class="activity-header">
                <span class="activity-phase">${act.phase || '第' + (idx + 1) + '阶段'}</span>
                <span class="activity-duration">⏱️ ${act.duration || 0} 分钟</span>
              </div>
              <p style="color: #333; margin-top: 5px;">📝 ${act.name || '未命名活动'}</p>
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${finalDesign.resources && finalDesign.resources.length > 0 ? `
        <div class="info-card" style="margin-top: 20px; background: linear-gradient(135deg, #e0e7ff 0%, #c7d2fe 100%);">
          <h3>📚 教学资源</h3>
          <p>${finalDesign.resources.map((r: any) => r.name || r).join('、') || '未指定'}</p>
        </div>
        ` : ''}
      </div>
      ` : ''}

      ${collaboratorOutput ? `
      <div class="section">
        <h2>💭 协作建议</h2>
        <div class="info-card">
          ${collaboratorOutput.questions && collaboratorOutput.questions.length > 0 ? `
          <h3>❓ 反思问题</h3>
          <p>${collaboratorOutput.questions.join('、')}</p>
          ` : ''}
          ${collaboratorOutput.alternatives && collaboratorOutput.alternatives.length > 0 ? `
          <h3 style="margin-top: 15px;">💡 替代方案</h3>
          <p>${collaboratorOutput.alternatives.join('、')}</p>
          ` : ''}
          ${collaboratorOutput.cognitiveConflicts && collaboratorOutput.cognitiveConflicts.length > 0 ? `
          <h3 style="margin-top: 15px;">⚡ 认知冲突</h3>
          <p>${collaboratorOutput.cognitiveConflicts.join('、')}</p>
          ` : ''}
        </div>
      </div>
      ` : ''}

      ${evaluatorOutput ? `
      <div class="section">
        <h2>📊 评价方案</h2>

        ${evaluatorOutput.dimensionMapping && evaluatorOutput.dimensionMapping.length > 0 ? `
        <div class="info-card">
          <h3>📐 评价维度</h3>
          <p>${evaluatorOutput.dimensionMapping.map((d: any) => `${d.dimension} (权重: ${Math.round((d.weight || 0) * 100)}%)`).join('、')}</p>
        </div>
        ` : ''}

        ${evaluatorOutput.rubrics && evaluatorOutput.rubrics.length > 0 ? `
        <h3 style="color: #333; margin-bottom: 15px;">📏 评价量规</h3>
        <div class="rubrics-grid">
          ${evaluatorOutput.rubrics.map((rubric: any, idx: number) => `
            <div class="rubric-card">
              <h4>${rubric.dimensionId || '维度' + (idx + 1)}</h4>
              ${rubric.levels ? rubric.levels.map((level: any) => `
                <span class="rubric-level ${level.level === '优秀' ? 'excellent' : level.level === '良好' ? 'good' : level.level === '合格' ? 'pass' : 'fail'}">
                  ${level.level}
                </span>
              `).join('') : ''}
            </div>
          `).join('')}
        </div>
        ` : ''}

        ${evaluatorOutput.evidenceCollection && evaluatorOutput.evidenceCollection.length > 0 ? `
        <div class="evidence-section">
          <h3>📋 证据收集</h3>
          ${evaluatorOutput.evidenceCollection.map((e: any) => `<span class="evidence-item">${e}</span>`).join('')}
        </div>
        ` : ''}
      </div>
      ` : ''}
    </div>

    <div class="footer">
      <p>该备课方案由跨学科备课系统生成 | 导出时间：${new Date().toLocaleString('zh-CN')}</p>
    </div>
  </div>
</body>
</html>`;

      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (error) {
      console.error('查看备课方案失败:', error);
      toast.error('查看失败，请稍后重试');
    }
  };

  // 组件挂载时获取备课方案列表
  useEffect(() => {
    fetchPlans();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-800">我的备课方案</h2>
        <Button onClick={fetchPlans} disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              刷新中...
            </>
          ) : (
            '刷新列表'
          )}
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        </div>
      ) : plans.length === 0 ? (
        <Card className="py-12 text-center">
          <CardContent>
            <p className="text-slate-500">您还没有保存任何备课方案</p>
            <p className="text-slate-400 text-sm mt-2">在备课过程中，点击"保存方案"按钮即可保存您的备课方案</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const stepColor = getStepColorConfig(plan.current_step);
            return (
              <Card key={plan._id} className="hover:shadow-lg transition-all duration-200 hover:-translate-y-1 border-slate-200">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 min-w-0">
                        <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
                        <CardTitle className="text-base font-semibold text-slate-800 min-w-0">{truncateTitle(plan.title)}</CardTitle>
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      {isPlanCompleted(plan) && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewPlan(plan)}
                            className="text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleExportPlan(plan)}
                            className="text-slate-400 hover:text-green-600 hover:bg-green-50"
                          >
                            <Download className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeletePlan(plan._id)}
                        disabled={isDeleting === plan._id}
                        className="text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        {isDeleting === plan._id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center gap-2 mb-3">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <span className="text-sm text-slate-500">
                      {new Date(plan.created_at).toLocaleString('zh-CN')}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 mb-4 min-h-[2.5rem]">
                    <BookOpen className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-slate-600 line-clamp-2 flex-1 overflow-hidden break-words">
                      {plan.topic}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <Badge variant="outline" className={`text-xs px-2 py-1 ${stepColor.bg} ${stepColor.text} ${stepColor.border}`}>
                      <Sparkles className="w-3 h-3 mr-1" />
                      {getStepDisplayName(plan.current_step)}
                    </Badge>
                    {!isPlanCompleted(plan) && (
                      <>
                        <Badge variant="outline" className="text-xs px-2 py-1 bg-red-50 text-red-600 border-red-200">
                          未完成
                        </Badge>
                        <Button
                          size="sm"
                          className="text-xs px-2 py-0.5 bg-blue-50 text-blue-600 hover:bg-blue-100"
                          onClick={() => handleContinuePrep(plan)}
                        >
                          <Play className="w-3 h-3 mr-1" />
                          继续备课
                        </Button>
                      </>
                    )}
                  </div>

                  {plan.content?.finalDesign?.subjects && plan.content.finalDesign.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-3 pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-400 mr-1">学科：</span>
                      {plan.content.finalDesign.subjects.map((subject: string, index: number) => (
                        <Badge key={index} variant="outline" className="text-xs px-2 py-0.5 bg-slate-50 text-slate-600 border-slate-200">
                          {subject}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
