'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Eye, XCircle, ArrowClockwise, CaretLeft, CaretRight,
  MagnifyingGlass, Funnel, Brain, Sparkle, X,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { Job, JobStatus } from '@/types/flowforge';

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-zinc-500/10 text-zinc-300',
  QUEUED: 'bg-blue-500/10 text-blue-400',
  SCHEDULED: 'bg-purple-500/10 text-purple-400',
  CLAIMED: 'bg-cyan-500/10 text-cyan-400',
  RUNNING: 'bg-emerald-500/10 text-emerald-400',
  COMPLETED: 'bg-teal-500/10 text-teal-400',
  FAILED: 'bg-red-500/10 text-red-400',
  CANCELLED: 'bg-zinc-500/10 text-zinc-400',
};

const STATUS_DOT: Record<string, string> = {
  DRAFT: 'bg-zinc-400',
  QUEUED: 'bg-blue-400',
  SCHEDULED: 'bg-purple-400',
  CLAIMED: 'bg-cyan-400',
  RUNNING: 'bg-emerald-400',
  COMPLETED: 'bg-teal-400',
  FAILED: 'bg-red-400',
  CANCELLED: 'bg-zinc-400',
};

export function JobsView() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const [type, setType] = useState<string>('');
  const [search, setSearch] = useState('');
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  const queryParams = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (status) queryParams.set('status', status);
  if (type) queryParams.set('type', type);
  if (search) queryParams.set('search', search);

  const { data, isLoading } = useQuery({
    queryKey: ['jobs', 'list', page, status, type, search],
    queryFn: () => apiClient.get<{ pagination: { total: number; totalPages: number; page: number } }>(`/api/v1/jobs?${queryParams}`),
    refetchInterval: 5_000,
  });

  const total = data?.pagination?.total ?? 0;
  const totalPages = data?.pagination?.totalPages ?? 1;

  async function cancelJob(id: string) {
    try {
      await apiClient.post(`/api/v1/jobs/${id}/cancel`);
      toast.success('Job cancelled');
      qc.invalidateQueries({ queryKey: ['jobs'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function retryJob(id: string) {
    try {
      await apiClient.post(`/api/v1/jobs/${id}/retry`);
      toast.success('Job requeued');
      qc.invalidateQueries({ queryKey: ['jobs'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  const jobs = (data as any)?.data ?? (data as any) ?? [];
  const jobArray = Array.isArray(jobs) ? jobs : [];

  return (
    <div className="p-5 space-y-4">
      {/* Filters */}
      <div className="enterprise-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Funnel className="w-3.5 h-3.5 text-zinc-500" />
          <span className="section-label">Filters</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div className="relative">
            <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
            <Input
              placeholder="Search jobs..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="bg-white/[0.03] border-white/[0.06] h-9 text-sm pl-9 focus:border-blue-500/40"
            />
          </div>
          <select
            className="bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 outline-none transition-all"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          >
            <option value="">All statuses</option>
            {['DRAFT','QUEUED','SCHEDULED','CLAIMED','RUNNING','COMPLETED','FAILED','CANCELLED'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select
            className="bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 text-sm text-zinc-200 focus:border-blue-500/40 outline-none transition-all"
            value={type}
            onChange={(e) => { setType(e.target.value); setPage(1); }}
          >
            <option value="">All types</option>
            {['IMMEDIATE','DELAYED','SCHEDULED','RECURRING','BATCH'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <Button
            variant="ghost"
            onClick={() => { setSearch(''); setStatus(''); setType(''); setPage(1); }}
            className="bg-white/[0.03] border border-white/[0.06] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] h-9 text-xs"
          >
            <X className="w-3.5 h-3.5 mr-1.5" />
            Clear filters
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center justify-between">
          <span className="section-label">Jobs</span>
          <span className="text-[10px] text-zinc-500 font-medium tabular-nums">{total} total</span>
        </div>
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="w-5 h-5 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin" />
            </div>
          ) : jobArray.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <Tray className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No jobs found</p>
              <p className="text-[10px] mt-0.5 text-zinc-600">Try adjusting your filters</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-white/[0.04] hover:bg-transparent">
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">ID</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Queue</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Type</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Status</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Priority</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Attempts</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em]">Created</TableHead>
                  <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobArray.map((j: any) => (
                  <TableRow key={j.id} className="data-table-row">
                    <TableCell className="text-xs font-mono text-zinc-400 py-2.5">{j.id.slice(0, 8)}</TableCell>
                    <TableCell className="text-[13px] text-zinc-300 font-medium">{j.queue?.name || '—'}</TableCell>
                    <TableCell className="text-xs text-zinc-500">{j.type}</TableCell>
                    <TableCell>
                      <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md inline-flex items-center gap-1.5', STATUS_COLORS[j.status])}>
                        <span className={cn('w-1.5 h-1.5 rounded-full', STATUS_DOT[j.status])} />
                        {j.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-mono font-bold text-zinc-400 tabular-nums">{j.priority}</TableCell>
                    <TableCell className="text-xs text-zinc-400 tabular-nums">{j.attemptCount}/{j.maxAttempts}</TableCell>
                    <TableCell className="text-[11px] text-zinc-500">{new Date(j.createdAt).toLocaleString()}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200" onClick={() => setSelectedJob(j)}>
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {['QUEUED', 'SCHEDULED', 'DRAFT'].includes(j.status) && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-300" onClick={() => cancelJob(j.id)}>
                            <XCircle className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        {j.status === 'FAILED' && (
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-emerald-400 hover:text-emerald-300 text-xs gap-1" onClick={() => retryJob(j.id)}>
                            <ArrowClockwise className="w-3 h-3" /> Retry
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-zinc-500 tabular-nums">{total.toLocaleString()} job(s) total</p>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <CaretLeft className="w-4 h-4" />
          </Button>
          <span className="text-[11px] text-zinc-400 font-medium tabular-nums min-w-[60px] text-center">Page {page} / {totalPages}</span>
          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            <CaretRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Job Detail Dialog */}
      <Dialog open={!!selectedJob} onOpenChange={(o) => !o && setSelectedJob(null)}>
        <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl shadow-black/40">
          <DialogHeader>
            <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
              <Eye className="w-4 h-4 text-blue-400" />
              Job Details
            </DialogTitle>
          </DialogHeader>
          {selectedJob && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-zinc-500 text-xs">ID:</span> <span className="font-mono text-zinc-300 text-xs">{selectedJob.id}</span></div>
                <div><span className="text-zinc-500 text-xs">Status:</span> <span className={cn('ml-1 text-[10px] uppercase px-1.5 py-0.5 rounded-md font-bold', STATUS_COLORS[selectedJob.status])}>{selectedJob.status}</span></div>
                <div><span className="text-zinc-500 text-xs">Queue:</span> <span className="text-zinc-300 text-xs">{(selectedJob as any).queue?.name || '—'}</span></div>
                <div><span className="text-zinc-500 text-xs">Type:</span> <span className="text-zinc-300 text-xs">{selectedJob.type}</span></div>
                <div><span className="text-zinc-500 text-xs">Priority:</span> <span className="text-zinc-300 font-mono">{selectedJob.priority}</span></div>
                <div><span className="text-zinc-500 text-xs">Attempts:</span> <span className="text-zinc-300 tabular-nums">{selectedJob.attemptCount}/{selectedJob.maxAttempts}</span></div>
                <div><span className="text-zinc-500 text-xs">Correlation:</span> <span className="font-mono text-zinc-400 text-xs">{selectedJob.correlationId || '—'}</span></div>
                <div><span className="text-zinc-500 text-xs">Created:</span> <span className="text-zinc-300 text-xs">{new Date(selectedJob.createdAt).toLocaleString()}</span></div>
              </div>

              <AiJobAnalysis job={selectedJob} />

              <div>
                <p className="text-xs text-zinc-500 mb-1.5 font-medium">Payload</p>
                <pre className="bg-black/20 border border-white/[0.04] rounded-lg p-3 text-xs text-zinc-300 overflow-x-auto max-h-40 font-mono">{JSON.stringify(selectedJob.payload, null, 2)}</pre>
              </div>
              {selectedJob.errorMessage && (
                <div>
                  <p className="text-xs text-zinc-500 mb-1.5 font-medium flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                    Error
                  </p>
                  <pre className="bg-red-950/20 border border-red-500/10 rounded-lg p-3 text-xs text-red-300 overflow-x-auto font-mono">{selectedJob.errorMessage}</pre>
                </div>
              )}
              {selectedJob.result && (
                <div>
                  <p className="text-xs text-zinc-500 mb-1.5 font-medium flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Result
                  </p>
                  <pre className="bg-emerald-950/10 border border-emerald-500/10 rounded-lg p-3 text-xs text-emerald-300 overflow-x-auto font-mono">{JSON.stringify(selectedJob.result, null, 2)}</pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Tray(props: { className?: string }) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" className={props.className}><path d="M224,128A96,96,0,1,1,128,32,96.11,96.11,0,0,1,224,128Zm-44.57-11.53a8,8,0,0,0-11.06-2.13l-24.76,14.82a8,8,0,0,0-2.87,10.94l12.77,26.83a8,8,0,0,0,11.06,2.13l24.76-14.82a8,8,0,0,0,2.87-10.94ZM147.14,101.4l-34.54,20.67A8,8,0,0,0,108,129v18a8,8,0,0,0,4.6,7.24l34.54,14.35A8,8,0,0,0,154,161V139.72A8,8,0,0,0,147.14,101.4ZM128,144a8,8,0,1,1,8-8A8,8,0,0,1,128,144ZM128,32a96,96,0,0,0-48,178.73V208a8,8,0,0,0,16,0V210.73A96.11,96.11,0,0,0,224,128,96,96,0,0,0,128,32Zm0,176a80,80,0,1,1,80-80A80.09,80.09,0,0,1,128,208Z" /></svg>;
}

function renderBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-zinc-100">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function AiJobAnalysis({ job }: { job: Job }) {
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);

  async function runAnalysis() {
    setAnalyzing(true);
    setAnalysis(null);
    try {
      const res = await apiClient.post<{ analysis: string; generatedAt: string }>('/api/v1/insights/ai-job-analysis', { jobId: job.id });
      setAnalysis(res.analysis);
    } catch {
      setAnalysis('AI analysis is currently unavailable. Please try again later.');
    } finally {
      setAnalyzing(false);
    }
  }

  if (job.status !== 'FAILED') return null;

  return (
    <div className="enterprise-card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.04]">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <Brain className="w-3 h-3 text-purple-400" />
          </div>
          <span className="text-xs font-bold text-zinc-200">AI Failure Analysis</span>
          <Sparkle className="w-2.5 h-2.5 text-purple-400" weight="fill" />
        </div>
        {!analysis && !analyzing && (
          <button
            onClick={runAnalysis}
            className="text-[10px] font-medium text-purple-400 hover:text-purple-300 px-2 py-1 rounded-md hover:bg-purple-500/10 transition-all flex items-center gap-1"
          >
            <Brain className="w-3 h-3" />
            Analyze
          </button>
        )}
      </div>
      <div className="p-4">
        {analyzing ? (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <div className="w-4 h-4 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin" />
            AI is analyzing the failure...
          </div>
        ) : analysis ? (
          <div className="text-xs text-zinc-300 leading-relaxed space-y-2">
            {analysis.split('\n').filter(Boolean).map((line, i) => {
              if (line.startsWith('### ')) {
                return <h4 key={i} className="text-[10px] font-bold text-zinc-200 uppercase tracking-[0.06em] pt-2 first:pt-0">{line.replace('### ', '')}</h4>;
              }
              if (line.startsWith('- ')) {
                return <li key={i} className="text-xs text-zinc-300 ml-4 list-disc">{renderBold(line.replace('- ', ''))}</li>;
              }
              return <p key={i} className="text-xs text-zinc-300">{renderBold(line)}</p>;
            })}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">Click "Analyze" to get an AI-powered failure analysis.</p>
        )}
      </div>
    </div>
  );
}
