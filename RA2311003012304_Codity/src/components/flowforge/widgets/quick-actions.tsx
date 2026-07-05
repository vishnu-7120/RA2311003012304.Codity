'use client';

import { Button } from '@/components/ui/button';
import { Plus, ArrowsClockwise, Download, Tray, ArrowRight, Sparkle, Star, ClockCounterClockwise, Keyboard } from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiClient } from '@/lib/stores/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuthStore } from '@/lib/stores/auth-store';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

interface RecentAction {
  type: string;
  label: string;
  timestamp: number;
}

interface FavoriteQueue {
  id: string;
  name: string;
}

const STORAGE_KEYS = {
  RECENT: 'flowforge-recent-actions',
  FAVORITES: 'flowforge-favorite-queues',
};

function getRecentActions(): RecentAction[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.RECENT) || '[]');
  } catch {
    return [];
  }
}

function addRecentAction(action: RecentAction) {
  const recent = getRecentActions();
  const updated = [action, ...recent.filter((a) => a.type !== action.type || a.label !== action.label)].slice(0, 5);
  localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(updated));
}

function getFavorites(): FavoriteQueue[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.FAVORITES) || '[]');
  } catch {
    return [];
  }
}

function toggleFavorite(queue: FavoriteQueue) {
  const favorites = getFavorites();
  const exists = favorites.find((f) => f.id === queue.id);
  const updated = exists
    ? favorites.filter((f) => f.id !== queue.id)
    : [...favorites, queue].slice(0, 5);
  localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(updated));
  return updated;
}

function formatTimeAgo(ts: number): string {
  const s = Date.now() - ts;
  if (s < 60_000) return 'just now';
  if (s < 3_600_000) return `${Math.round(s / 60_000)}m ago`;
  return `${Math.round(s / 3_600_000)}h ago`;
}

export function QuickActions() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [createQueueOpen, setCreateQueueOpen] = useState(false);
  const [createJobOpen, setCreateJobOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [queueForm, setQueueForm] = useState({ name: '', priority: 0, concurrency: 1, timeoutSeconds: 300, maxRetries: 3, projectId: '' });
  const [jobForm, setJobForm] = useState({ queueId: '', type: 'IMMEDIATE', priority: 0, payload: '{}' });
  const [aiAssist, setAiAssist] = useState<{ loading: boolean; description: string; result: any | null }>({ loading: false, description: '', result: null });
  const [projects, setProjects] = useState<any[]>([]);
  const [queues, setQueues] = useState<any[]>([]);
  const [recentActions, setRecentActions] = useState<RecentAction[]>([]);
  const [favorites, setFavorites] = useState<FavoriteQueue[]>([]);

  // Load recent actions and favorites on mount
  useEffect(() => {
    setRecentActions(getRecentActions());
    setFavorites(getFavorites());
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K: Enqueue job
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCreateJobOpen(true);
        loadQueues();
      }
      // Ctrl+Shift+N: Create queue
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'N') {
        e.preventDefault();
        setCreateQueueOpen(true);
        loadProjects();
      }
      // Escape: Close dialogs
      if (e.key === 'Escape') {
        setCreateQueueOpen(false);
        setCreateJobOpen(false);
        setShowShortcuts(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  async function loadProjects() {
    try {
      const data = await apiClient.get<any[]>('/api/v1/projects?pageSize=100');
      setProjects(data);
      if (data.length > 0) setQueueForm((f) => ({ ...f, projectId: data[0].id }));
    } catch { /* ignore */ }
  }

  async function loadQueues() {
    try {
      const data = await apiClient.get<any[]>('/api/v1/queues?pageSize=100');
      setQueues(data);
      if (data.length > 0) setJobForm((f) => ({ ...f, queueId: data[0].id }));
    } catch { /* ignore */ }
  }

  async function createQueue() {
    try {
      await apiClient.post('/api/v1/queues', queueForm);
      toast.success('Queue created successfully');
      setCreateQueueOpen(false);
      qc.invalidateQueries({ queryKey: ['queues'] });
      addRecentAction({ type: 'create-queue', label: queueForm.name, timestamp: Date.now() });
      setRecentActions(getRecentActions());
    } catch (e: any) {
      toast.error(e.message || 'Failed to create queue');
    }
  }

  async function createJob() {
    try {
      const payload = JSON.parse(jobForm.payload);
      await apiClient.post('/api/v1/jobs', { ...jobForm, payload });
      toast.success('Job enqueued successfully');
      setCreateJobOpen(false);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      const queueName = queues.find((q) => q.id === jobForm.queueId)?.name || 'unknown';
      addRecentAction({ type: 'enqueue-job', label: `Job to ${queueName}`, timestamp: Date.now() });
      setRecentActions(getRecentActions());
    } catch (e: any) {
      toast.error(e.message || 'Failed to enqueue job');
    }
  }

  async function runAiAssist() {
    if (!aiAssist.description.trim()) { toast.error('Describe the job you want to create'); return; }
    setAiAssist((p) => ({ ...p, loading: true }));
    try {
      const queue = queues.find((q) => q.id === jobForm.queueId);
      const result = await apiClient.post<any>('/api/v1/insights/enqueue-assist', {
        queueName: queue?.name || 'default',
        jobType: jobForm.type,
        description: aiAssist.description,
      });
      setAiAssist((p) => ({ ...p, loading: false, result }));
      if (result?.suggestedPayload) {
        setJobForm((f) => ({ ...f, payload: JSON.stringify(result.suggestedPayload, null, 2) }));
      }
      if (result?.suggestedPriority !== undefined) {
        setJobForm((f) => ({ ...f, priority: result.suggestedPriority }));
      }
    } catch (e: any) {
      toast.error(e.message || 'AI assist failed');
      setAiAssist((p) => ({ ...p, loading: false }));
    }
  }

  async function retryFailed() {
    try {
      const r = await apiClient.post<{ retried: number }>('/api/v1/jobs/retry-failed');
      toast.success(`Retried ${r.retried} failed job(s)`);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      addRecentAction({ type: 'retry-failed', label: `${r.retried} jobs`, timestamp: Date.now() });
      setRecentActions(getRecentActions());
    } catch (e: any) {
      toast.error(e.message || 'Retry failed');
    }
  }

  async function exportAudit() {
    try {
      const res = await fetch('/api/v1/audit/export?format=csv', {
        headers: { Authorization: `Bearer ${useAuthStore.getState().accessToken}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Audit logs exported');
      addRecentAction({ type: 'export-logs', label: 'CSV export', timestamp: Date.now() });
      setRecentActions(getRecentActions());
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    }
  }

  const handleToggleFavorite = useCallback((queue: { id: string; name: string }) => {
    const updated = toggleFavorite(queue);
    setFavorites(updated);
    toast.success(updated.find((f) => f.id === queue.id) ? 'Added to favorites' : 'Removed from favorites');
  }, []);

  const canManage = user && (user.role === 'OWNER' || user.role === 'ADMIN' || user.role === 'MEMBER');

  const actions = [
    { label: 'Create Queue', icon: Plus, onClick: () => { setCreateQueueOpen(true); loadProjects(); }, primary: true, disabled: !canManage, shortcut: 'Ctrl+Shift+N' },
    { label: 'Enqueue Job', icon: Tray, onClick: () => { setCreateJobOpen(true); loadQueues(); }, primary: false, shortcut: 'Ctrl+K' },
    { label: 'Retry Failed', icon: ArrowsClockwise, onClick: retryFailed, primary: false },
    { label: 'Export Logs', icon: Download, onClick: exportAudit, primary: false },
  ];

  return (
    <div className="space-y-2">
      {/* Main Actions Row */}
      <div className="flex flex-wrap items-center gap-2">
        {actions.map((action, i) => (
          <motion.div
            key={action.label}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03, duration: 0.2 }}
          >
            {action.primary ? (
              <Dialog open={createQueueOpen} onOpenChange={(o) => { setCreateQueueOpen(o); if (o) loadProjects(); }}>
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    className="h-8 bg-blue-500 hover:bg-blue-400 text-white shadow-sm shadow-blue-500/20 text-xs font-medium gap-1.5"
                    disabled={action.disabled}
                  >
                    <action.icon className="w-3.5 h-3.5" weight="bold" />
                    {action.label}
                    {action.shortcut && (
                      <kbd className="ml-1 text-[9px] text-blue-200/60 font-mono">{action.shortcut}</kbd>
                    )}
                  </Button>
                </DialogTrigger>
                <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] rounded-2xl shadow-2xl shadow-black/40">
                  <DialogHeader>
                    <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
                      <Plus className="w-4 h-4 text-blue-400" />
                      Create Queue
                    </DialogTitle>
                    <DialogDescription className="text-zinc-500 text-xs">
                      Configure a new work queue for job routing
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-zinc-300 text-xs font-medium">Project</Label>
                      <select
                        className="w-full bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 focus:ring-1 focus:ring-blue-500/10 outline-none transition-all"
                        value={queueForm.projectId}
                        onChange={(e) => setQueueForm({ ...queueForm, projectId: e.target.value })}
                      >
                        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-zinc-300 text-xs font-medium">Name</Label>
                      <Input
                        value={queueForm.name}
                        onChange={(e) => setQueueForm({ ...queueForm, name: e.target.value })}
                        className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40"
                        placeholder="email-campaign"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-zinc-300 text-xs font-medium">Priority</Label>
                        <Input type="number" value={queueForm.priority} onChange={(e) => setQueueForm({ ...queueForm, priority: Number(e.target.value) })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-zinc-300 text-xs font-medium">Concurrency</Label>
                        <Input type="number" min={1} value={queueForm.concurrency} onChange={(e) => setQueueForm({ ...queueForm, concurrency: Number(e.target.value) })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-zinc-300 text-xs font-medium">Timeout (s)</Label>
                        <Input type="number" value={queueForm.timeoutSeconds} onChange={(e) => setQueueForm({ ...queueForm, timeoutSeconds: Number(e.target.value) })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-zinc-300 text-xs font-medium">Max retries</Label>
                        <Input type="number" min={0} value={queueForm.maxRetries} onChange={(e) => setQueueForm({ ...queueForm, maxRetries: Number(e.target.value) })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
                      </div>
                    </div>
                  </div>
                  <DialogFooter className="gap-2">
                    <Button variant="ghost" onClick={() => setCreateQueueOpen(false)} className="text-zinc-400 hover:text-zinc-200">Cancel</Button>
                    <Button onClick={createQueue} className="bg-blue-500 hover:bg-blue-400 text-white gap-1.5">
                      Create Queue <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 bg-white/[0.03] border border-white/[0.06] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.05] text-xs font-medium gap-1.5"
                onClick={action.onClick}
                title={action.shortcut ? `Shortcut: ${action.shortcut}` : undefined}
              >
                <action.icon className="w-3.5 h-3.5" />
                {action.label}
                {action.shortcut && (
                  <kbd className="ml-1 text-[9px] text-zinc-600 font-mono">{action.shortcut}</kbd>
                )}
              </Button>
            )}
          </motion.div>
        ))}

        {/* Keyboard shortcuts hint */}
        <Button
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.02]"
          onClick={() => setShowShortcuts(true)}
          title="Keyboard shortcuts"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Recent Actions */}
      <AnimatePresence>
        {recentActions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-2 text-[10px] text-zinc-600">
              <ClockCounterClockwise className="w-3 h-3" />
              <span className="font-medium">Recent:</span>
              {recentActions.slice(0, 3).map((action, i) => (
                <span key={i} className="text-zinc-500">
                  {action.label}
                  <span className="text-zinc-700 ml-1">({formatTimeAgo(action.timestamp)})</span>
                  {i < Math.min(recentActions.length, 3) - 1 && <span className="text-zinc-800 ml-1.5">·</span>}
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Favorite Queues */}
      <AnimatePresence>
        {favorites.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-2 text-[10px]">
              <Star className="w-3 h-3 text-amber-400/60" weight="fill" />
              <span className="text-zinc-600 font-medium">Favorites:</span>
              <div className="flex items-center gap-1">
                {favorites.map((fav) => (
                  <button
                    key={fav.id}
                    onClick={() => {
                      setJobForm((f) => ({ ...f, queueId: fav.id }));
                      setCreateJobOpen(true);
                      loadQueues();
                    }}
                    className="px-2 py-0.5 text-[10px] text-zinc-400 bg-white/[0.03] border border-white/[0.04] rounded-md hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
                  >
                    {fav.name}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Keyboard Shortcuts Dialog */}
      <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
        <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] rounded-2xl shadow-2xl shadow-black/40 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-blue-400" />
              Keyboard Shortcuts
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {[
              { keys: ['Ctrl', 'K'], label: 'Enqueue Job' },
              { keys: ['Ctrl', 'Shift', 'N'], label: 'Create Queue' },
              { keys: ['Esc'], label: 'Close dialogs' },
            ].map((shortcut) => (
              <div key={shortcut.label} className="flex items-center justify-between py-1.5">
                <span className="text-xs text-zinc-300">{shortcut.label}</span>
                <div className="flex items-center gap-1">
                  {shortcut.keys.map((key) => (
                    <kbd key={key} className="kbd">{key}</kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Job Dialog */}
      <Dialog open={createJobOpen} onOpenChange={(o) => { setCreateJobOpen(o); if (o) loadQueues(); }}>
        <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] rounded-2xl shadow-2xl shadow-black/40">
          <DialogHeader>
            <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
              <Tray className="w-4 h-4 text-emerald-400" />
              Enqueue Job
            </DialogTitle>
            <DialogDescription className="text-zinc-500 text-xs">
              Submit a new job to a queue for processing
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-zinc-300 text-xs font-medium flex items-center gap-2">
                AI Assist
                <Button type="button" size="sm" variant="ghost" className="h-5 px-2 text-[10px] text-purple-400 hover:text-purple-300"
                  onClick={runAiAssist} disabled={aiAssist.loading}>
                  {aiAssist.loading ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Sparkle className="w-3 h-3 mr-1" weight="fill" />}
                  Generate
                </Button>
              </Label>
              <input
                className="w-full bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:border-purple-500/40 outline-none transition-all"
                placeholder="Describe the job in plain English..."
                value={aiAssist.description}
                onChange={(e) => setAiAssist((p) => ({ ...p, description: e.target.value }))}
                onKeyDown={(e) => { if (e.key === 'Enter') runAiAssist(); }}
              />
              {aiAssist.result?.tips?.length > 0 && (
                <div className="mt-1 space-y-1">
                  {aiAssist.result.tips.map((tip: string, i: number) => (
                    <p key={i} className="text-[10px] text-purple-400/80 flex items-start gap-1">
                      <Sparkle className="w-2.5 h-2.5 mt-0.5 shrink-0" weight="fill" />
                      {tip}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-zinc-300 text-xs font-medium">Queue</Label>
              <div className="flex items-center gap-2">
                <select
                  className="flex-1 bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 outline-none transition-all"
                  value={jobForm.queueId}
                  onChange={(e) => setJobForm({ ...jobForm, queueId: e.target.value })}
                >
                  {queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const queue = queues.find((q) => q.id === jobForm.queueId);
                    if (queue) {
                      const updated = toggleFavorite({ id: queue.id, name: queue.name });
                      setFavorites(updated);
                    }
                  }}
                  className={cn(
                    'p-2 rounded-lg border transition-colors',
                    favorites.some((f) => f.id === jobForm.queueId)
                      ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                      : 'bg-white/[0.03] border-white/[0.06] text-zinc-500 hover:text-zinc-300',
                  )}
                  title="Toggle favorite"
                >
                  <Star className="w-4 h-4" weight={favorites.some((f) => f.id === jobForm.queueId) ? 'fill' : 'regular'} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Type</Label>
                <select
                  className="w-full bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 outline-none transition-all"
                  value={jobForm.type}
                  onChange={(e) => setJobForm({ ...jobForm, type: e.target.value })}
                >
                  <option value="IMMEDIATE">Immediate</option>
                  <option value="DELAYED">Delayed</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="RECURRING">Recurring</option>
                  <option value="BATCH">Batch</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Priority</Label>
                <Input type="number" value={jobForm.priority} onChange={(e) => setJobForm({ ...jobForm, priority: Number(e.target.value) })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-zinc-300 text-xs font-medium">Payload (JSON)</Label>
              <Textarea rows={5} value={jobForm.payload} onChange={(e) => setJobForm({ ...jobForm, payload: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs font-mono focus:border-blue-500/40" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setCreateJobOpen(false)} className="text-zinc-400 hover:text-zinc-200">Cancel</Button>
            <Button onClick={createJob} className="bg-blue-500 hover:bg-blue-400 text-white gap-1.5">
              Enqueue Job <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Rows(props: { className?: string }) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" className={props.className}><path d="M224,128A96,96,0,1,1,128,32,96.11,96.11,0,0,1,224,128Zm-44.57-11.53a8,8,0,0,0-11.06-2.13l-24.76,14.82a8,8,0,0,0-2.87,10.94l12.77,26.83a8,8,0,0,0,11.06,2.13l24.76-14.82a8,8,0,0,0,2.87-10.94ZM147.14,101.4l-34.54,20.67A8,8,0,0,0,108,129v18a8,8,0,0,0,4.6,7.24l34.54,14.35A8,8,0,0,0,154,161V139.72A8,8,0,0,0,147.14,101.4ZM128,144a8,8,0,1,1,8-8A8,8,0,0,1,128,144ZM128,32a96,96,0,0,0-48,178.73V208a8,8,0,0,0,16,0V210.73A96.11,96.11,0,0,0,224,128,96,96,0,0,0,128,32Zm0,176a80,80,0,1,1,80-80A80.09,80.09,0,0,1,128,208Z" /></svg>;
}
