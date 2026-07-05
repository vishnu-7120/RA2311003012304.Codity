'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { CheckCircle, Bell } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useWebSocket } from '@/lib/ws/use-ws';
import type { Notification } from '@/types/flowforge';
import { AiNotificationInsights } from '../widgets/ai-notification-insights';
import { Loader2 } from 'lucide-react';

const SEVERITY_COLORS: Record<string, string> = {
  INFO: 'bg-blue-500/10 text-blue-400',
  WARNING: 'bg-amber-500/10 text-amber-400',
  CRITICAL: 'bg-red-500/10 text-red-400',
};

const SEVERITY_DOT: Record<string, string> = {
  INFO: 'bg-blue-400',
  WARNING: 'bg-amber-400',
  CRITICAL: 'bg-red-400',
};

export function NotificationsView() {
  const qc = useQueryClient();

  useWebSocket({
    namespace: 'notifications',
    onEvent: (event) => {
      if (event === 'notification.created') {
        qc.invalidateQueries({ queryKey: ['notifications'] });
      }
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => apiClient.get<Notification[]>('/api/v1/notifications?pageSize=100'),
    refetchInterval: 30_000,
  });

  async function acknowledge(id: string) {
    try {
      await apiClient.patch(`/api/v1/notifications/${id}/acknowledge`, {});
      toast.success('Acknowledged');
      qc.invalidateQueries({ queryKey: ['notifications'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>;

  return (
    <div className="p-5 space-y-4">
      <div className="enterprise-card p-4"><AiNotificationInsights /></div>

      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-zinc-500" />
            <span className="section-label">Notifications</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-medium tabular-nums">{data?.length || 0} total</span>
        </div>
        <div className="p-3 space-y-1.5">
          {!data || data.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <Bell className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No notifications</p>
              <p className="text-[10px] mt-0.5 text-zinc-600">You&apos;re all caught up</p>
            </div>
          ) : (
            data.map((n) => (
              <div key={n.id} className={cn(
                'flex items-start gap-3 p-3 rounded-lg transition-colors',
                n.status === 'ACKNOWLEDGED' ? 'opacity-50 hover:opacity-70' : 'hover:bg-white/[0.02]',
              )}>
                <div className={cn('w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5', SEVERITY_COLORS[n.severity])}>
                  <span className={cn('w-1.5 h-1.5 rounded-full', SEVERITY_DOT[n.severity])} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn('text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md', SEVERITY_COLORS[n.severity])}>{n.severity}</span>
                    <span className="text-[13px] font-semibold text-zinc-200">{n.title}</span>
                    <span className="text-[10px] text-zinc-500">{n.type}</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">{n.message}</p>
                  <p className="text-[10px] text-zinc-500 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
                </div>
                {n.status !== 'ACKNOWLEDGED' && (
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-zinc-400 hover:text-emerald-400" onClick={() => acknowledge(n.id)}>
                    <CheckCircle className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
