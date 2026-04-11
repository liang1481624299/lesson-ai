import React from 'react';
import type { Agent, AgentMessage } from '@/types/agent';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Bot, 
  Play, 
  RotateCcw, 
  CheckCircle2, 
  Loader2, 
  AlertCircle,
  Send,
  Clock
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

interface AgentCardProps {
  agent: Agent;
  messages: AgentMessage[];
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onReset: () => void;
  isActive: boolean;
  canActivate: boolean;
  output?: React.ReactNode;
}

const statusConfig = {
  idle: {
    icon: Bot,
    color: 'text-slate-500',
    bgColor: 'bg-slate-100',
    label: '待启动',
  },
  processing: {
    icon: Loader2,
    color: 'text-blue-500',
    bgColor: 'bg-blue-100',
    label: '处理中',
  },
  completed: {
    icon: CheckCircle2,
    color: 'text-green-500',
    bgColor: 'bg-green-100',
    label: '已完成',
  },
  error: {
    icon: AlertCircle,
    color: 'text-red-500',
    bgColor: 'bg-red-100',
    label: '错误',
  },
};

export const AgentCard: React.FC<AgentCardProps> = ({
  agent,
  messages,
  inputValue,
  onInputChange,
  onSubmit,
  onReset,
  isActive,
  canActivate,
  output,
}) => {
  const status = statusConfig[agent.status];
  const StatusIcon = status.icon;

  return (
    <Card 
      className={`h-full transition-all duration-300 ${
        isActive ? 'ring-2 ring-blue-500 shadow-lg' : ''
      } ${agent.status === 'completed' ? 'border-green-300' : ''}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div 
              className={`w-10 h-10 rounded-lg ${status.bgColor} flex items-center justify-center`}
            >
              <StatusIcon className={`w-5 h-5 ${status.color} ${agent.status === 'processing' ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-slate-800">
                {agent.name}
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                {agent.description}
              </p>
            </div>
          </div>
          <Badge 
            variant="outline" 
            className={`${status.bgColor} ${status.color} border-0`}
          >
            {status.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* 输入区域 */}
        {isActive && agent.status !== 'completed' && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">
              输入问题或指令
            </label>
            <Textarea
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder="请输入需要分析的教学问题..."
              className="min-h-[80px] resize-none"
              disabled={agent.status === 'processing'}
            />
            <div className="flex gap-2">
              <Button
                onClick={onSubmit}
                disabled={!inputValue.trim() || agent.status === 'processing'}
                className="flex-1"
                size="sm"
              >
                {agent.status === 'processing' ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    处理中...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 mr-2" />
                    开始分析
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={onReset}
                size="sm"
              >
                <RotateCcw className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}

        {/* 消息历史 */}
        {messages.length > 0 && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              处理记录
            </label>
            <ScrollArea className="h-[120px] rounded-md border border-slate-200 bg-slate-50 p-2">
              <div className="space-y-2">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-2 rounded-md text-sm ${
                      msg.type === 'input'
                        ? 'bg-blue-50 text-blue-800'
                        : msg.type === 'output'
                        ? 'bg-green-50 text-green-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-xs opacity-70 mb-1">
                      {msg.type === 'input' && <Send className="w-3 h-3" />}
                      {msg.type === 'output' && <CheckCircle2 className="w-3 h-3" />}
                      {msg.type === 'system' && <Bot className="w-3 h-3" />}
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </div>
                    <div className="line-clamp-2">{msg.content}</div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {/* 输出展示区域 */}
        {output && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">
              分析结果
            </label>
            <div className="rounded-md border border-slate-200 overflow-hidden">
              {output}
            </div>
          </div>
        )}

        {/* 未激活提示 */}
        {!isActive && !canActivate && agent.status === 'idle' && (
          <div className="p-4 text-center text-slate-400 bg-slate-50 rounded-md">
            <Bot className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">等待前置智能体完成...</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default AgentCard;
