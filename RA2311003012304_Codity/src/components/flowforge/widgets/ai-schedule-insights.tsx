'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Loader2, Calendar, AlertTriangle, Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Conflict { description: string; severity: string }
interface Suggestion { scheduleName: string; suggestion: string }

export function AiScheduleInsights() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'schedule-optimizer'],
    queryFn: () => apiClient.get<{ conflicts: Conflict[]; suggestions: Suggestion[]; overallHealth: string }>('/api/v1/insights/schedule-optimizer'),
    refetchInterval: 120_000,
  });

  if (isLoading) return <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;
  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Calendar className="w-4 h-4 text-violet-400" />
        <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">AI Schedule Optimizer</span>
      </div>
      <p className="text-xs text-zinc-500 italic">{data.overallHealth}</p>
      {data.conflicts?.map((c, i) => (
        <div key={i} className={cn(
          'rounded-lg p-2.5 border text-xs',
          c.severity === 'HIGH' ? 'bg-red-500/5 border-red-900/30 border-l-2 border-l-red-500' :
          'bg-amber-500/5 border-amber-900/30 border-l-2 border-l-amber-500',
        )}>
          <div className="flex items-center gap-1.5 mb-1">
            <AlertTriangle className="w-3 h-3 text-amber-400" />
            <span className="font-medium text-zinc-200">Conflict</span>
          </div>
          <p className="text-zinc-400">{c.description}</p>
        </div>
      ))}
      {data.suggestions?.map((s, i) => (
        <div key={i} className="rounded-lg p-2.5 border border-zinc-800/50 border-l-2 border-l-blue-500 text-xs">
          <div className="flex items-center gap-1.5 mb-1">
            <Lightbulb className="w-3 h-3 text-blue-400" />
            <span className="font-medium text-zinc-200">{s.scheduleName}</span>
          </div>
          <p className="text-zinc-400">{s.suggestion}</p>
        </div>
      ))}
    </div>
  );
}
