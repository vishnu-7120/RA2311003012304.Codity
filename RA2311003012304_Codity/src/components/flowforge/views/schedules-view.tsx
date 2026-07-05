'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Plus, Pause, Play, Clock, Calendar, Timer } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { ScheduledJob } from '@/types/flowforge';
import { AiScheduleInsights } from '../widgets/ai-schedule-insights';
import { Loader2 } from 'lucide-react';

export function SchedulesView() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    queueId: '',
    name: '',
    cronExpression: '0 * * * *',
    intervalMs: '',
    scheduledAt: '',
    payload: '{}',
    timezone: 'UTC',
  });
  const [queues, setQueues] = useState<any[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['schedules'],
    queryFn: () => apiClient.get<ScheduledJob[]>('/api/v1/schedules?pageSize=100'),
    refetchInterval: 30_000,
  });

  async function loadQueues() {
    const data = await apiClient.get<any[]>('/api/v1/queues?pageSize=100');
    setQueues(data);
    if (data.length > 0) setForm((f) => ({ ...f, queueId: data[0].id }));
  }

  async function create() {
    try {
      const payload = JSON.parse(form.payload);
      const body: any = {
        queueId: form.queueId,
        name: form.name,
        payload,
        timezone: form.timezone,
      };
      if (form.cronExpression) body.cronExpression = form.cronExpression;
      if (form.intervalMs) body.intervalMs = Number(form.intervalMs);
      if (form.scheduledAt) body.scheduledAt = new Date(form.scheduledAt).toISOString();
      await apiClient.post('/api/v1/schedules', body);
      toast.success('Schedule created');
      setCreateOpen(false);
      qc.invalidateQueries({ queryKey: ['schedules'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function togglePause(s: ScheduledJob) {
    try {
      if (s.status === 'ACTIVE') {
        await apiClient.post(`/api/v1/schedules/${s.id}/pause`);
        toast.success('Schedule paused');
      } else {
        await apiClient.post(`/api/v1/schedules/${s.id}/resume`);
        toast.success('Schedule resumed');
      }
      qc.invalidateQueries({ queryKey: ['schedules'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function del(id: string) {
    if (!confirm('Delete this schedule?')) return;
    try {
      await apiClient.delete(`/api/v1/schedules/${id}`);
      toast.success('Schedule deleted');
      qc.invalidateQueries({ queryKey: ['schedules'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>;

  return (
    <div className="p-5 space-y-4">
      <div className="enterprise-card p-4"><AiScheduleInsights /></div>

      <div className="flex justify-end">
        <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (o) loadQueues(); }}>
          <DialogTrigger asChild>
            <Button className="bg-blue-500 hover:bg-blue-400 text-white gap-1.5 h-8 text-xs">
              <Plus className="w-3.5 h-3.5" weight="bold" /> New Schedule
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] max-w-lg rounded-2xl shadow-2xl shadow-black/40">
            <DialogHeader>
              <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
                <Timer className="w-4 h-4 text-blue-400" />
                Create Schedule
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Queue</Label>
                <select className="w-full bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 outline-none transition-all" value={form.queueId} onChange={(e) => setForm({ ...form, queueId: e.target.value })}>
                  {queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" placeholder="Daily report" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Cron expression</Label>
                  <Input value={form.cronExpression} onChange={(e) => setForm({ ...form, cronExpression: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm font-mono" placeholder="0 9 * * MON-FRI" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Timezone</Label>
                  <Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" placeholder="UTC" />
                </div>
              </div>
              <p className="text-[10px] text-zinc-500">Or use one-time / interval instead of cron:</p>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">One-time at (ISO)</Label>
                  <Input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Interval (ms)</Label>
                  <Input type="number" value={form.intervalMs} onChange={(e) => setForm({ ...form, intervalMs: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" placeholder="60000" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Payload (JSON)</Label>
                <Textarea rows={4} value={form.payload} onChange={(e) => setForm({ ...form, payload: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs font-mono focus:border-blue-500/40" />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)} className="text-zinc-400 hover:text-zinc-200">Cancel</Button>
              <Button onClick={create} className="bg-blue-500 hover:bg-blue-400 text-white gap-1.5">Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center gap-2">
          <Timer className="w-4 h-4 text-zinc-500" />
          <span className="section-label">Schedules</span>
        </div>
        <div className="overflow-x-auto">
          {!data || data.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <Timer className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No schedules yet</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.04]">
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Name</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Trigger</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Status</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Next Run</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Last Run</th>
                  <th className="text-right px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id} className="data-table-row">
                    <td className="px-5 py-2.5 font-medium text-zinc-200 text-[13px]">{s.name}</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-400">
                      {s.cronExpression && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{s.cronExpression}</span>}
                      {s.intervalMs && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />every {s.intervalMs}ms</span>}
                      {s.scheduledAt && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(s.scheduledAt).toLocaleString()}</span>}
                    </td>
                    <td className="px-5 py-2.5">
                      <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md inline-flex items-center gap-1.5',
                        s.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-400' :
                        s.status === 'PAUSED' ? 'bg-amber-500/10 text-amber-400' :
                        'bg-zinc-500/10 text-zinc-400')}>
                        <span className={cn('w-1.5 h-1.5 rounded-full',
                          s.status === 'ACTIVE' ? 'bg-emerald-400' : s.status === 'PAUSED' ? 'bg-amber-400' : 'bg-zinc-500')} />
                        {s.status}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-xs text-zinc-400">{s.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : '—'}</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-500">{s.lastRunAt ? new Date(s.lastRunAt).toLocaleString() : '—'}</td>
                    <td className="px-5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200" onClick={() => togglePause(s)}>
                          {s.status === 'ACTIVE' ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-300" onClick={() => del(s.id)}>Delete</Button>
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
