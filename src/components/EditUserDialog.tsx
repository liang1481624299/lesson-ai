import { useState, useEffect } from 'react';
import type { User } from '@/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { getSession, updateUserInfo, updatePassword } from '@/lib/session';

interface EditUserDialogProps {
  open: boolean;
  user: User | null;
  onOpenChange: (open: boolean) => void;
  onSave: (updatedUser: User, password: string) => void;
  onChangePassword?: () => void;
}

export function EditUserDialog({ open, user, onOpenChange, onSave, onChangePassword }: EditUserDialogProps) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);

  // 当对话框打开或用户信息改变时，更新表单数据
  useEffect(() => {
    if (open && user) {
      setName(user.name || '');
      setUsername(user.username || '');
    }
  }, [open, user]);

  // 当user改变时更新表单
  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
  };

  const handleSave = async () => {
    // 验证
    if (!name.trim()) {
      toast.error('昵称不能为空');
      return;
    }

    setLoading(true);
    try {
      // 获取当前会话
      const session = getSession();
      if (!session) {
        toast.error('会话已过期，请重新登录');
        return;
      }

      // 更新用户信息（只更新昵称）
      const infoResult = await updateUserInfo(session.sessionId, name);
      if (!infoResult.success) {
        toast.error(infoResult.message);
        setLoading(false);
        return;
      }

      // 更新本地会话中的昵称
      const updatedSession = {
        ...session,
        nickname: name,
      };
      localStorage.setItem('user_session', JSON.stringify(updatedSession));

      const updatedUser: User = {
        ...user!,
        name,
        username,
      };

      onSave(updatedUser, '');
      handleOpenChange(false);
      toast.success('用户信息已更新');
    } catch (error) {
      console.error('保存失败:', error);
      toast.error('更新失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>编辑用户信息</DialogTitle>
          <DialogDescription>
            修改你的昵称
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* 昵称 */}
          <div className="space-y-2">
            <Label htmlFor="name">昵称</Label>
            <Input
              id="name"
              placeholder="请输入昵称"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
            />
          </div>

          {/* 用户名 - 仅显示，不可编辑 */}
          <div className="space-y-2">
            <Label htmlFor="username">用户名</Label>
            <Input
              id="username"
              placeholder="用户名"
              value={username}
              disabled={true}
              className="bg-slate-100 cursor-not-allowed"
            />
            <p className="text-xs text-slate-500">用户名无法修改</p>
          </div>

          <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-700">
            <p className="font-medium mb-1">编辑说明：</p>
            <ul className="space-y-1 list-disc list-inside text-xs">
              <li>可以修改昵称</li>
              <li>用户名无法修改</li>
              <li>要修改密码，请点击下方的"修改密码"按钮</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <div className="flex items-center justify-between w-full">
            <Button
              variant="outline"
              onClick={() => onChangePassword?.()}
              disabled={loading}
            >
              修改密码
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={loading}
              >
                取消
              </Button>
              <Button
                onClick={handleSave}
                disabled={loading}
              >
                {loading ? '保存中...' : '保存'}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
