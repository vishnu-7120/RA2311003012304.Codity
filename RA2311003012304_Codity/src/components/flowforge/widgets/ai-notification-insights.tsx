'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Loader2, Bell, ShieldAlert, CheckCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Incident { title: string; severity: string; relatedNotifications: string[]; remediation: string }

export function AiNotificationInsights() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'notification-analysis'],
    queryFn: () => apiClient.get<{ incidents: Incident[]; noise: string[] }>('/api/v1/insights/notification-analysis'),
    refetchInterval: 60_000,
  });

  if (isLoading) return <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;
  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Bell className="w-4 h-4 text-amber-400" />
        <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">AI Notification Insights</span>
        {data.noise?.length > 0 && (
          <span className="text-[10px] text-zinc-500 ml-auto flex items-center gap-1">
            <CheckCheck className="w-3 h-3" />{data.noise.length} suppressible
          </span>
        )}
      </div>
      {data.incidents?.length === 0 ? (
        <p className="text-xs text-zinc-500">No active incidents detected.</p>
      ) : (
        data.incidents?.map((inc, i) => (
          <div key={i} className={cn(
            'rounded-lg p-3 border text-xs',
            inc.severity === 'CRITICAL' ? 'bg-red-500/5 border-red-900/30' :
            inc.severity === 'WARNING' ? 'bg-amber-500/5 border-amber-900/30' :
            'bg-blue-500/5 border-blue-900/30',
          )}>
            <div className="flex items-center gap-2 mb-1">
              <ShieldAlert className={cn('w-3.5 h-3.5', inc.severity === 'CRITICAL' ? 'text-red-400' : 'text-amber-400')} />
              <span className="font-semibold text-zinc-200">{inc.title}</span>
            </div>
            <p className="text-zinc-400 mt-1">{inc.remediation}</p>
            {inc.relatedNotifications?.length > 0 && (
              <p className="text-[10px] text-zinc-500 mt-1">{inc.relatedNotifications.length} related notification(s)</p>
            )}
          </div>
        ))
      )}
    </div>
  );
}
