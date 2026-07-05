'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Download, Scroll } from '@phosphor-icons/react';
import { useAuthStore } from '@/lib/stores/auth-store';
import { toast } from 'sonner';
import { AiAuditInsights } from '../widgets/ai-audit-insights';
import { Loader2 } from 'lucide-react';

export function AuditView() {
  const token = useAuthStore((s) => s.accessToken);
  const [filters, setFilters] = useState({ action: '', resourceType: '', actorId: '', correlationId: '', startDate: '', endDate: '', search: '' });
  const [page, setPage] = useState(1);

  const qp = new URLSearchParams({ page: String(page), pageSize: '50' });
  Object.entries(filters).forEach(([k, v]) => v && qp.set(k, v));

  const { data, isLoading } = useQuery({
    queryKey: ['audit', page, filters],
    queryFn: () => apiClient.get<any>(`/api/v1/audit/logs?${qp}`),
  });

  async function exportCsv() {
    try {
      const qp = new URLSearchParams();
      if (filters.startDate) qp.set('startDate', filters.startDate);
      if (filters.endDate) qp.set('endDate', filters.endDate);
      const res = await fetch(`/api/v1/audit/export?format=csv&${qp}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `audit-${Date.now()}.csv`; a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported');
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
      <div className="enterprise-card p-4"><AiAuditInsights /></div>

      <div className="enterprise-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Scroll className="w-3.5 h-3.5 text-zinc-500" />
          <span className="section-label">Filters</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Input placeholder="Action" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Input placeholder="Resource type" value={filters.resourceType} onChange={(e) => setFilters({ ...filters, resourceType: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Input placeholder="Actor ID" value={filters.actorId} onChange={(e) => setFilters({ ...filters, actorId: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Input placeholder="Correlation ID" value={filters.correlationId} onChange={(e) => setFilters({ ...filters, correlationId: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Input type="datetime-local" value={filters.startDate} onChange={(e) => setFilters({ ...filters, startDate: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Input type="datetime-local" value={filters.endDate} onChange={(e) => setFilters({ ...filters, endDate: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Input placeholder="Search..." value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} className="bg-white/[0.03] border-white/[0.06] text-xs h-8" />
          <Button size="sm" variant="ghost" onClick={exportCsv} className="bg-white/[0.03] border border-white/[0.06] h-8 text-xs gap-1.5 text-zinc-300 hover:text-zinc-100"><Download className="w-3.5 h-3.5" /> Export CSV</Button>
        </div>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.04] flex items-center justify-between">
          <span className="section-label">Audit Trail</span>
          <span className="text-[10px] text-zinc-500 font-medium tabular-nums">{total} entries</span>
        </div>
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>
          ) : arr.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <Scroll className="w-8 h-8 mb-2 opacity-20" />
              <p className="text-sm font-medium">No audit entries</p>
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/[0.04]">
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Timestamp</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Actor</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Action</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Resource</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">IP</th>
                  <th className="text-left px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Correlation</th>
                </tr>
              </thead>
              <tbody>
                {arr.map((e: any) => (
                  <tr key={e.id} className="data-table-row">
                    <td className="px-5 py-2.5 text-zinc-400">{new Date(e.createdAt).toLocaleString()}</td>
                    <td className="px-5 py-2.5 text-zinc-300 font-medium">{e.actor?.email || '—'}</td>
                    <td className="px-5 py-2.5 text-emerald-400 font-semibold">{e.action}</td>
                    <td className="px-5 py-2.5 text-zinc-300">{e.resourceType}{e.resourceId ? `:${e.resourceId.slice(0, 8)}` : ''}</td>
                    <td className="px-5 py-2.5 text-zinc-500 font-mono">{e.ipAddress || '—'}</td>
                    <td className="px-5 py-2.5 text-zinc-500 font-mono">{e.correlationId?.slice(0, 12) || '—'}</td>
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
