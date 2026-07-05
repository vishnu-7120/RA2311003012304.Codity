'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { ArrowClockwise, Warning } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { AiDlqAnalysis } from '../widgets/ai-dlq-analysis';
import { Loader2 } from 'lucide-react';

export function DlqView() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');

  const queryParams = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (status) queryParams.set('status', status);

  const { data, isLoading } = useQuery({
    queryKey: ['dlq', page, status],
    queryFn: () => apiClient.get<any>(`/api/v1/dlq?${queryParams}`),
    refetchInterval: 30_000,
  });

  async function requeue(id: string) {
    try {
      await apiClient.post(`/api/v1/dlq/${id}/requeue`, {});
      toast.success('Job requeued from DLQ');
      qc.invalidateQueries({ queryKey: ['dlq'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  const items = (data as any)?.data ?? (data as any) ?? [];
  const arr = Array.isArray(items) ? items : [];
  const total = (data as any)?.pagination?.total ?? 0;
  const totalPages = (data as any)?.pagination?.totalPages ?? 1;

  return (
    <div className="p-5 space-y-4">
      <AiDlqAnalysis />

      <div className="enterprise-card p-4">
        <div className="flex items-center gap-3">
          <select className="bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 outline-none transition-all" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="REQUEUED">Requeued</option>
            <option value="DISCARDED">Discarded</option>
          </select>
          <span className="text-[11px] text-zinc-500 tabular-nums">{total} DLQ entr{total === 1 ? 'y' : 'ies'}</span>
        </div>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center gap-2">
          <Warning className="w-4 h-4 text-red-400" />
          <span className="section-label">Dead Letter Queue</span>
        </div>
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>
          ) : arr.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <Warning className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No DLQ entries</p>
              <p className="text-[10px] mt-0.5 text-zinc-600">All jobs are processing successfully</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.04]">
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Job ID</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Failed At</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Attempts</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Error</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Status</th>
                  <th className="text-right px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {arr.map((e: any) => (
                  <tr key={e.id} className="data-table-row">
                    <td className="px-5 py-2.5 font-mono text-xs text-zinc-400">{e.jobId?.slice(0, 12)}</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-400">{new Date(e.failedAt).toLocaleString()}</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-400 tabular-nums">{e.attemptCount}</td>
                    <td className="px-5 py-2.5 text-xs text-red-300 max-w-md truncate" title={e.errorMessage || ''}>{e.errorMessage || '—'}</td>
                    <td className="px-5 py-2.5">
                      <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md inline-flex items-center gap-1.5',
                        e.status === 'PENDING_REVIEW' ? 'bg-amber-500/10 text-amber-400' :
                        e.status === 'REQUEUED' ? 'bg-emerald-500/10 text-emerald-400' :
                        'bg-zinc-500/10 text-zinc-400')}>
                        <span className={cn('w-1.5 h-1.5 rounded-full',
                          e.status === 'PENDING_REVIEW' ? 'bg-amber-400' : e.status === 'REQUEUED' ? 'bg-emerald-400' : 'bg-zinc-500')} />
                        {e.status}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      {e.status === 'PENDING_REVIEW' && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-emerald-400 hover:text-emerald-300 gap-1" onClick={() => requeue(e.id)}>
                          <ArrowClockwise className="w-3.5 h-3.5" /> Requeue
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="flex justify-between items-center">
        <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)} className="bg-white/[0.03] border border-white/[0.06] text-zinc-400 hover:text-zinc-200 h-8 text-xs">Prev</Button>
        <span className="text-[11px] text-zinc-400 tabular-nums">Page {page} / {totalPages}</span>
        <Button size="sm" variant="ghost" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="bg-white/[0.03] border border-white/[0.06] text-zinc-400 hover:text-zinc-200 h-8 text-xs">Next</Button>
      </div>
    </div>
  );
}
