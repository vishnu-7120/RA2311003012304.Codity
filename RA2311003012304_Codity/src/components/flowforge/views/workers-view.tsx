'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Power, Play, Plus, ArrowsClockwise, WifiHigh, TreeStructure } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { WorkerGrid } from '../widgets/worker-grid';
import type { Worker } from '@/types/flowforge';
import { Loader2 } from 'lucide-react';

export function WorkersView() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['workers', 'list'],
    queryFn: () => apiClient.get<Worker[]>('/api/v1/workers?pageSize=100'),
    refetchInterval: 5_000,
  });

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', hostname: '', maxConcurrency: 5, cpuUsage: 0, memoryUsage: 0, tags: '' });
  const [submitting, setSubmitting] = useState(false);

  async function shutdown(id: string, name: string) {
    if (!confirm(`Gracefully shutdown worker "${name}"? In-flight jobs will be reclaimed.`)) return;
    try {
      await apiClient.post(`/api/v1/workers/${id}/shutdown`, { graceful: true, gracePeriodMs: 30000 });
      toast.success(`Worker "${name}" shutting down`);
      qc.invalidateQueries({ queryKey: ['workers'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function bringOnline(id: string, name: string) {
    try {
      await apiClient.post('/api/v1/workers/bring-online', { workerIds: [id] });
      toast.success(`Worker "${name}" brought online`);
      qc.invalidateQueries({ queryKey: ['workers'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function bringAllOnline() {
    try {
      const res = await apiClient.post<{ count: number }>('/api/v1/workers/bring-online', {});
      toast.success(`${res.count} worker(s) brought online`);
      qc.invalidateQueries({ queryKey: ['workers'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function rebalance() {
    try {
      const res = await apiClient.post<{ message: string }>('/api/v1/workers/rebalance', {});
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ['workers'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function addWorker() {
    if (!form.name.trim()) { toast.error('Worker name is required'); return; }
    setSubmitting(true);
    try {
      const tags = form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : undefined;
      await apiClient.post('/api/v1/workers/create', {
        name: form.name.trim(),
        hostname: form.hostname.trim() || undefined,
        maxConcurrency: form.maxConcurrency,
        cpuUsage: form.cpuUsage,
        memoryUsage: form.memoryUsage,
        tags,
      });
      toast.success(`Worker "${form.name}" created`);
      setAddOpen(false);
      setForm({ name: '', hostname: '', maxConcurrency: 5, cpuUsage: 0, memoryUsage: 0, tags: '' });
      qc.invalidateQueries({ queryKey: ['workers'] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  const offlineCount = data?.filter((w) => w.status === 'OFFLINE' || w.status === 'SHUTTING_DOWN').length || 0;

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>;

  return (
    <div className="p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <TreeStructure className="w-5 h-5 text-zinc-400" />
            Workers
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">Manage worker pool, add workers, and rebalance workload</p>
        </div>
        <div className="flex items-center gap-2">
          {offlineCount > 0 && (
            <Button size="sm" variant="ghost" className="h-8 text-xs bg-white/[0.03] border border-white/[0.06] text-zinc-300 hover:text-zinc-100 gap-1.5" onClick={bringAllOnline}>
              <WifiHigh className="w-3.5 h-3.5 text-emerald-400" />
              Bring All Online ({offlineCount})
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-8 text-xs bg-white/[0.03] border border-white/[0.06] text-zinc-300 hover:text-zinc-100 gap-1.5" onClick={rebalance}>
            <ArrowsClockwise className="w-3.5 h-3.5" />
            Rebalance
          </Button>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-8 text-xs bg-blue-500 hover:bg-blue-400 text-white gap-1.5">
                <Plus className="w-3.5 h-3.5" weight="bold" />
                Add Worker
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] rounded-2xl shadow-2xl shadow-black/40">
              <DialogHeader>
                <DialogTitle className="text-base text-zinc-100 font-bold">Add New Worker</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Worker Name *</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="worker-05"
                    className="bg-white/[0.03] border-white/[0.06] h-9 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Hostname</Label>
                  <Input
                    value={form.hostname}
                    onChange={(e) => setForm({ ...form, hostname: e.target.value })}
                    placeholder="node-05.example.com"
                    className="bg-white/[0.03] border-white/[0.06] h-9 text-sm"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1.5">
                    <Label className="text-zinc-300 text-xs font-medium">Concurrency</Label>
                    <Input type="number" min={1} max={100} value={form.maxConcurrency} onChange={(e) => setForm({ ...form, maxConcurrency: Number(e.target.value) || 5 })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-zinc-300 text-xs font-medium">CPU %</Label>
                    <Input type="number" min={0} max={100} value={form.cpuUsage} onChange={(e) => setForm({ ...form, cpuUsage: Number(e.target.value) || 0 })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-zinc-300 text-xs font-medium">Memory %</Label>
                    <Input type="number" min={0} max={100} value={form.memoryUsage} onChange={(e) => setForm({ ...form, memoryUsage: Number(e.target.value) || 0 })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Tags (comma-separated)</Label>
                  <Input
                    value={form.tags}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                    placeholder="high-memory, gpu, prod"
                    className="bg-white/[0.03] border-white/[0.06] h-9 text-sm"
                  />
                </div>
                <Button className="w-full h-9 text-sm bg-blue-500 hover:bg-blue-400 text-white gap-1.5" onClick={addWorker} disabled={submitting}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" weight="bold" />}
                  Create Worker
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Worker Grid */}
      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center justify-between">
          <span className="section-label">Worker Pool</span>
          <span className="text-[10px] text-zinc-500 font-medium tabular-nums">{data?.length || 0} registered</span>
        </div>
        <div className="p-4">
          <WorkerGrid />
        </div>
      </div>

      {/* Workers Table */}
      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04]">
          <span className="section-label">All Workers</span>
        </div>
        <div className="overflow-x-auto">
          {!data || data.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <TreeStructure className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No workers registered</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.04]">
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Name</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Hostname</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Status</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Load</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">CPU/MEM</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Heartbeat</th>
                  <th className="text-right px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.map((w) => (
                  <tr key={w.id} className="data-table-row">
                    <td className="px-5 py-2.5 font-medium text-zinc-200 text-[13px]">{w.name}</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-500 font-mono">{w.hostname || '—'}</td>
                    <td className="px-5 py-2.5">
                      <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md inline-flex items-center gap-1.5',
                        w.status === 'ONLINE' ? 'bg-emerald-500/10 text-emerald-400' :
                        w.status === 'SHUTTING_DOWN' ? 'bg-amber-500/10 text-amber-400' :
                        'bg-zinc-500/10 text-zinc-400')}>
                        <span className={cn('w-1.5 h-1.5 rounded-full',
                          w.status === 'ONLINE' ? 'bg-emerald-400' : w.status === 'SHUTTING_DOWN' ? 'bg-amber-400' : 'bg-zinc-500')} />
                        {w.status}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-xs text-zinc-400 tabular-nums">{w.currentLoad}/{w.maxConcurrency}</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-400 tabular-nums">{w.cpuUsage.toFixed(0)}% / {w.memoryUsage.toFixed(0)}%</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-500">{new Date(w.lastHeartbeatAt).toLocaleTimeString()}</td>
                    <td className="px-5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        {(w.status === 'OFFLINE' || w.status === 'SHUTTING_DOWN') && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-emerald-400 hover:text-emerald-300" onClick={() => bringOnline(w.id, w.name)} title="Bring online">
                            <Play className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        {w.status === 'ONLINE' && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-300" onClick={() => shutdown(w.id, w.name)} title="Shutdown">
                            <Power className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
