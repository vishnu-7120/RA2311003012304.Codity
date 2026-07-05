'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import type { Queue } from '@/types/flowforge';
import { ArrowUp, ArrowDown, ArrowsDownUp, ListChecks } from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';

interface Props {
  compact?: boolean;
}

type SortKey = 'name' | 'status' | 'priority' | 'jobsProcessedToday' | 'peakQueueSize';
type SortDir = 'asc' | 'desc';

export function QueueTable({ compact }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const { data, isLoading } = useQuery({
    queryKey: ['queues', 'list'],
    queryFn: () => apiClient.get<Queue[]>('/api/v1/queues?pageSize=100'),
    refetchInterval: 5_000,
  });

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const sorted = data
    ? [...data].sort((a, b) => {
        const aVal = a[sortKey];
        const bVal = b[sortKey];
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return sortDir === 'asc' ? Number(aVal) - Number(bVal) : Number(bVal) - Number(aVal);
      })
    : [];

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ArrowsDownUp className="w-3 h-3 ml-1 opacity-20" />;
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 ml-1 text-blue-400" weight="bold" />
      : <ArrowDown className="w-3 h-3 ml-1 text-blue-400" weight="bold" />;
  };

  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;
  if (!data || data.length === 0) return (
    <div className="flex flex-col items-center justify-center py-8 text-zinc-500">
      <ListChecks className="w-8 h-8 mb-2 opacity-20" />
      <p className="text-sm font-medium">No queues yet</p>
      <p className="text-[10px] mt-0.5 text-zinc-600">Create a queue to get started</p>
    </div>
  );

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="border-white/[0.04] hover:bg-transparent">
            <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer select-none w-[200px]" onClick={() => toggleSort('name')}>
              <div className="flex items-center">Name <SortIcon k="name" /></div>
            </TableHead>
            <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer select-none" onClick={() => toggleSort('status')}>
              <div className="flex items-center">Status <SortIcon k="status" /></div>
            </TableHead>
            <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer select-none" onClick={() => toggleSort('priority')}>
              <div className="flex items-center">Priority <SortIcon k="priority" /></div>
            </TableHead>
            {!compact && (
              <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer select-none" onClick={() => toggleSort('jobsProcessedToday')}>
                <div className="flex items-center">Processed <SortIcon k="jobsProcessedToday" /></div>
              </TableHead>
            )}
            <TableHead className="text-zinc-500 text-[10px] font-semibold uppercase tracking-[0.06em] text-right cursor-pointer select-none" onClick={() => toggleSort('peakQueueSize')}>
              <div className="flex items-center justify-end">Peak <SortIcon k="peakQueueSize" /></div>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((q, i) => (
            <motion.tr
              key={q.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.015, duration: 0.2 }}
              className="data-table-row group"
            >
              <TableCell className="font-semibold text-zinc-200 text-[13px] py-2.5">{q.name}</TableCell>
              <TableCell>
                <span className={cn(
                  'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md inline-flex items-center gap-1.5',
                  q.status === 'ACTIVE'
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : q.status === 'PAUSED'
                    ? 'bg-amber-500/10 text-amber-400'
                    : 'bg-zinc-500/10 text-zinc-400',
                )}>
                  <span className={cn(
                    'w-1.5 h-1.5 rounded-full',
                    q.status === 'ACTIVE' ? 'bg-emerald-400' : q.status === 'PAUSED' ? 'bg-amber-400' : 'bg-zinc-500',
                  )} />
                  {q.status}
                </span>
              </TableCell>
              <TableCell>
                <span className={cn(
                  'text-xs font-mono font-bold tabular-nums',
                  q.priority > 5 ? 'text-amber-400' : q.priority > 2 ? 'text-zinc-300' : 'text-zinc-500',
                )}>
                  {q.priority}
                </span>
              </TableCell>
              {!compact && <TableCell className="text-[13px] text-zinc-400 font-medium tabular-nums">{q.jobsProcessedToday?.toLocaleString()}</TableCell>}
              <TableCell className="text-right">
                <span className="text-xs font-mono font-semibold text-zinc-400 tabular-nums">{q.peakQueueSize}</span>
              </TableCell>
            </motion.tr>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
