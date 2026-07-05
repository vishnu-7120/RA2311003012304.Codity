'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Sparkle } from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';

export function AiDashboardSummary() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'dashboard-summary'],
    queryFn: () => apiClient.get<{ summary: string }>('/api/v1/insights/dashboard-summary'),
    refetchInterval: 120_000,
  });

  if (isLoading) return <div className="flex justify-center py-4"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;

  const html = (data?.summary || '')
    .replace(/\*\*(.+?)\*\*/g, '<strong class="text-zinc-200 font-semibold">$1</strong>')
    .replace(/\n/g, '<br/>');

  return (
    <div className="enterprise-card p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-purple-500/[0.03] via-transparent to-blue-500/[0.02]" />
      <div className="relative flex items-start gap-3">
        <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center flex-shrink-0">
          <Sparkle className="w-3.5 h-3.5 text-purple-400" weight="fill" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500 mb-1.5">AI Status Summary</p>
          <p className="text-xs text-zinc-400 leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </div>
  );
}
