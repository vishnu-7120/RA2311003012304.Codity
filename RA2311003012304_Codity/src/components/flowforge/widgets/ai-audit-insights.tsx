'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Loader2, Shield, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Anomaly { description: string; severity: string; relatedEvents: string[] }

export function AiAuditInsights() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'audit-anomalies'],
    queryFn: () => apiClient.get<{ anomalies: Anomaly[]; riskLevel: string; summary: string }>('/api/v1/insights/audit-anomalies'),
  });

  if (isLoading) return <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;
  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Shield className="w-4 h-4 text-emerald-400" />
        <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">AI Audit Intelligence</span>
        <span className={cn(
          'text-[10px] uppercase px-1.5 py-0.5 rounded ml-auto',
          data.riskLevel === 'HIGH' ? 'bg-red-500/10 text-red-400' :
          data.riskLevel === 'MEDIUM' ? 'bg-amber-500/10 text-amber-400' :
          'bg-emerald-500/10 text-emerald-400',
        )}>{data.riskLevel} risk</span>
      </div>
      <p className="text-xs text-zinc-400">{data.summary}</p>
      {data.anomalies?.map((a, i) => (
        <div key={i} className={cn(
          'rounded-lg p-2.5 border text-xs',
          a.severity === 'HIGH' ? 'bg-red-500/5 border-red-900/30 border-l-2 border-l-red-500' :
          'bg-amber-500/5 border-amber-900/30 border-l-2 border-l-amber-500',
        )}>
          <div className="flex items-center gap-1.5 mb-1">
            <AlertTriangle className={cn('w-3 h-3', a.severity === 'HIGH' ? 'text-red-400' : 'text-amber-400')} />
            <span className="font-medium text-zinc-200">{a.severity}</span>
          </div>
          <p className="text-zinc-400">{a.description}</p>
        </div>
      ))}
    </div>
  );
}
