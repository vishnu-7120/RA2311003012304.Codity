'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Loader2, AlertTriangle } from 'lucide-react';

export function AiDlqAnalysis() {
  const { data, isLoading } = useQuery({
    queryKey: ['ai', 'dlq-analysis'],
    queryFn: () => apiClient.get<{ analysis: string }>('/api/v1/insights/dlq-analysis'),
    refetchInterval: 60_000,
  });

  if (isLoading) return <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;

  const html = (data?.analysis || '')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br/>');

  return (
    <div className="bento-card p-4 space-y-2">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-400" />
        <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">AI DLQ Analysis</span>
      </div>
      <p className="text-xs text-zinc-400 leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
