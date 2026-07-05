'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pause, Play, Trash, ListChecks } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useState } from 'react';
import type { Queue } from '@/types/flowforge';
import { AiQueueInsights } from '../widgets/ai-queue-insights';
import { Loader2 } from 'lucide-react';

export function QueuesView() {
  const qc = useQueryClient();
  const [confirmPurge, setConfirmPurge] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['queues', 'list'],
    queryFn: () => apiClient.get<Queue[]>('/api/v1/queues?pageSize=100'),
    refetchInterval: 10_000,
  });

  async function togglePause(q: Queue) {
    try {
      if (q.status === 'ACTIVE') {
        await apiClient.post(`/api/v1/queues/${q.id}/pause`);
        toast.success(`Queue "${q.name}" paused`);
      } else {
        await apiClient.post(`/api/v1/queues/${q.id}/resume`);
        toast.success(`Queue "${q.name}" resumed`);
      }
      qc.invalidateQueries({ queryKey: ['queues'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function purge(q: Queue) {
    try {
      const r = await apiClient.delete<{ jobsDeleted: number }>(`/api/v1/queues/${q.id}/purge`);
      toast.success(`Purged ${r.jobsDeleted} job(s) from "${q.name}"`);
      setConfirmPurge(null);
      qc.invalidateQueries({ queryKey: ['queues'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>;

  return (
    <div className="p-5 space-y-4">
      <div className="enterprise-card p-4">
        <AiQueueInsights />
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-zinc-500" />
            <span className="section-label">All Queues</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-medium tabular-nums">{data?.length || 0} queues</span>
        </div>
        <div className="overflow-x-auto">
          {!data || data.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <ListChecks className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No queues yet</p>
              <p className="text-[10px] mt-0.5 text-zinc-600">Create a queue to get started</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-white/[0.04] hover:bg-transparent">
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Name</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Status</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Priority</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Concurrency</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Timeout</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Retries</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Processed</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Peak</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((q) => (
                  <TableRow key={q.id} className="data-table-row">
                    <TableCell className="font-semibold text-zinc-200 text-[13px] py-2.5">{q.name}</TableCell>
                    <TableCell>
                      <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md inline-flex items-center gap-1.5',
                        q.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400')}>
                        <span className={cn('w-1.5 h-1.5 rounded-full', q.status === 'ACTIVE' ? 'bg-emerald-400' : 'bg-amber-400')} />
                        {q.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-mono font-bold text-zinc-400 tabular-nums">{q.priority}</TableCell>
                    <TableCell className="text-xs text-zinc-400 tabular-nums">{q.concurrency}</TableCell>
                    <TableCell className="text-xs text-zinc-400 tabular-nums">{q.timeoutSeconds}s</TableCell>
                    <TableCell className="text-xs text-zinc-400 tabular-nums">{q.maxRetries}</TableCell>
                    <TableCell className="text-xs text-zinc-400 tabular-nums">{q.jobsProcessedToday}</TableCell>
                    <TableCell className="text-xs font-mono text-zinc-400 tabular-nums">{q.peakQueueSize}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200" onClick={() => togglePause(q)}>
                          {q.status === 'ACTIVE' ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-300" onClick={() => setConfirmPurge(q.id)}>
                          <Trash className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {confirmPurge && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setConfirmPurge(null)}>
          <div className="enterprise-card bg-surface-elevated max-w-md p-0 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-white/[0.04]">
              <h3 className="text-sm font-bold text-red-300 flex items-center gap-2">
                <Trash className="w-4 h-4" />
                Confirm Purge
              </h3>
            </div>
            <div className="p-5">
              <p className="text-sm text-zinc-300 mb-4">This will permanently delete all QUEUED jobs in this queue.</p>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setConfirmPurge(null)} className="flex-1 text-zinc-400 hover:text-zinc-200">Cancel</Button>
                <Button className="flex-1 bg-red-500 hover:bg-red-400 text-white gap-1.5" onClick={() => {
                  const q = data?.find((x) => x.id === confirmPurge);
                  if (q) purge(q);
                }}>
                  <Trash className="w-3.5 h-3.5" />
                  Purge All Jobs
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
