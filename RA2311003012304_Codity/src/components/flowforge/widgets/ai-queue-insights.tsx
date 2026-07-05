'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Loader2, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Assessment { queueName: string; health: string; message: string }
interface Rec { queueName: string; title: string; description: string; priority: string }

export function AiQueueInsights() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'queue-health'],
    queryFn: () => apiClient.get<{ assessments: Assessment[]; recommendations: Rec[] }>('/api/v1/insights/queue-analysis'),
    refetchInterval: 60_000,
  });

  if (isLoading) return <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;
  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-blue-400" />
        <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">AI Queue Health</span>
      </div>
      {data.assessments?.map((a) => (
        <div key={a.queueName} className={cn(
          'rounded-lg p-3 border text-xs',
          a.health === 'healthy' ? 'bg-emerald-500/5 border-emerald-900/30' :
          a.health === 'degraded' ? 'bg-amber-500/5 border-amber-900/30' :
          'bg-red-500/5 border-red-900/30',
        )}>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-semibold text-zinc-200">{a.queueName}</span>
            <span className={cn(
              'text-[10px] uppercase px-1 py-0.5 rounded',
              a.health === 'healthy' ? 'bg-emerald-500/10 text-emerald-400' :
              a.health === 'degraded' ? 'bg-amber-500/10 text-amber-400' :
              'bg-red-500/10 text-red-400',
            )}>{a.health}</span>
          </div>
          <p className="text-zinc-400">{a.message}</p>
        </div>
      ))}
      {data.recommendations?.map((r, i) => (
        <div key={i} className={cn(
          'rounded-lg p-2.5 border border-zinc-800/50 text-xs',
          r.priority === 'HIGH' ? 'border-l-2 border-l-red-500' :
          r.priority === 'MEDIUM' ? 'border-l-2 border-l-amber-500' :
          'border-l-2 border-l-blue-500',
        )}>
          <span className="font-medium text-zinc-200">{r.title}</span>
          <p className="text-zinc-400 mt-0.5">{r.description}</p>
        </div>
      ))}
    </div>
  );
}
