'use client';

import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import type { Worker } from '@/types/flowforge';
import { ComputerTower, Cpu, HardDrive, WifiHigh, Clock, CheckCircle, XCircle, ListChecks, X } from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Props {
  compact?: boolean;
}

function formatUptime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  return `${hours}h ${minutes}m`;
}

function WorkerDetailDialog({ worker, open, onClose }: { worker: Worker | null; open: boolean; onClose: () => void }) {
  if (!worker) return null;

  const loadPct = worker.maxConcurrency > 0 ? (worker.currentLoad / worker.maxConcurrency) * 100 : 0;
  const isOnline = worker.status === 'ONLINE';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] rounded-2xl shadow-2xl shadow-black/40 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
            <ComputerTower className="w-4 h-4 text-cyan-400" />
            {worker.name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Status & Uptime */}
          <div className="flex items-center justify-between p-3 bg-white/[0.02] rounded-xl border border-white/[0.04]">
            <div className="flex items-center gap-2">
              <span className={cn(
                'w-2 h-2 rounded-full',
                isOnline ? 'bg-emerald-400' : 'bg-zinc-600',
              )} />
              <span className="text-sm font-medium text-zinc-200">{worker.status}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <Clock className="w-3 h-3" />
              Uptime: {formatUptime(worker.registeredAt || worker.lastHeartbeatAt)}
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-white/[0.02] rounded-xl border border-white/[0.04]">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Status</p>
              <p className="text-lg font-bold text-zinc-200">{worker.status}</p>
            </div>
            <div className="p-3 bg-white/[0.02] rounded-xl border border-white/[0.04]">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Max Concurrency</p>
              <p className="text-lg font-bold text-zinc-200 tabular-nums">{worker.maxConcurrency}</p>
            </div>
            <div className="p-3 bg-white/[0.02] rounded-xl border border-white/[0.04]">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">CPU Usage</p>
              <div className="flex items-center gap-2">
                <p className={cn('text-lg font-bold tabular-nums', worker.cpuUsage > 80 ? 'text-red-400' : 'text-zinc-200')}>
                  {worker.cpuUsage.toFixed(0)}%
                </p>
                <Cpu className="w-3.5 h-3.5 text-zinc-500" />
              </div>
            </div>
            <div className="p-3 bg-white/[0.02] rounded-xl border border-white/[0.04]">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Memory</p>
              <div className="flex items-center gap-2">
                <p className={cn('text-lg font-bold tabular-nums', worker.memoryUsage > 80 ? 'text-red-400' : 'text-zinc-200')}>
                  {worker.memoryUsage.toFixed(0)}%
                </p>
                <HardDrive className="w-3.5 h-3.5 text-zinc-500" />
              </div>
            </div>
          </div>

          {/* Load Bar */}
          <div>
            <div className="flex justify-between text-[10px] mb-1.5">
              <span className="text-zinc-500">Concurrency Load</span>
              <span className="text-zinc-400 tabular-nums">{worker.currentLoad}/{worker.maxConcurrency}</span>
            </div>
            <div className="h-2 bg-white/[0.04] rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, loadPct)}%` }}
                transition={{ duration: 0.5 }}
                className={cn(
                  'h-full rounded-full',
                  loadPct > 80 ? 'bg-red-500' : loadPct > 50 ? 'bg-amber-500' : 'bg-emerald-500',
                )}
              />
            </div>
          </div>

          {/* Worker ID */}
          <div className="p-2.5 bg-white/[0.02] rounded-lg border border-white/[0.04]">
            <p className="text-[10px] text-zinc-600 mb-0.5">Worker ID</p>
            <p className="text-xs text-zinc-400 font-mono">{worker.id}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function WorkerGrid({ compact }: Props) {
  const { data, isLoading } = useQuery({
    queryKey: ['workers', 'list'],
    queryFn: () => apiClient.get<Worker[]>('/api/v1/workers?pageSize=100'),
    refetchInterval: 5_000,
  });

  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);

  const handleWorkerClick = useCallback((worker: Worker) => {
    setSelectedWorker(worker);
  }, []);

  const handleCloseDialog = useCallback(() => {
    setSelectedWorker(null);
  }, []);

  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>;
  if (!data || data.length === 0) return (
    <div className="flex flex-col items-center justify-center py-8 text-zinc-500">
      <ComputerTower className="w-8 h-8 mb-2 opacity-20" />
      <p className="text-sm font-medium">No workers registered</p>
      <p className="text-[10px] mt-0.5 text-zinc-600">Workers will appear once they connect</p>
    </div>
  );

  const limit = compact ? 8 : data.length;
  const workers = data.slice(0, limit);

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {workers.map((w, i) => {
          const loadPct = w.maxConcurrency > 0 ? (w.currentLoad / w.maxConcurrency) * 100 : 0;
          const isOnline = w.status === 'ONLINE';
          const isShutting = w.status === 'SHUTTING_DOWN';
          return (
            <motion.div
              key={w.id}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.02, duration: 0.2 }}
              onClick={() => handleWorkerClick(w)}
              className="enterprise-card p-3 space-y-2 group cursor-pointer hover:shadow-md hover:shadow-black/10 hover:border-white/[0.1] transition-all duration-200"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0',
                    isOnline ? 'bg-emerald-500/10' : isShutting ? 'bg-amber-500/10' : 'bg-zinc-500/10',
                  )}>
                    <ComputerTower className={cn(
                      'w-3.5 h-3.5',
                      isOnline ? 'text-emerald-400' : isShutting ? 'text-amber-400' : 'text-zinc-500',
                    )} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-zinc-200 truncate">{w.name}</p>
                    <p className="text-[10px] text-zinc-500 font-mono">{w.id.slice(0, 8)}</p>
                  </div>
                </div>
                <div className="relative">
                  <div className={cn(
                    'w-2 h-2 rounded-full',
                    isOnline ? 'bg-emerald-400' : isShutting ? 'bg-amber-400' : 'bg-zinc-600',
                  )} />
                  {isOnline && (
                    <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-25" />
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div>
                  <div className="flex justify-between text-[10px] font-medium mb-0.5">
                    <span className="text-zinc-500">Load</span>
                    <span className={cn(
                      'tabular-nums font-semibold',
                      loadPct > 80 ? 'text-red-400' : loadPct > 50 ? 'text-amber-400' : 'text-emerald-400',
                    )}>
                      {w.currentLoad}/{w.maxConcurrency}
                    </span>
                  </div>
                  <div className="h-1 bg-white/[0.04] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, loadPct)}%` }}
                      transition={{ duration: 0.4 }}
                      className={cn(
                        'h-full rounded-full',
                        loadPct > 80 ? 'bg-red-500' : loadPct > 50 ? 'bg-amber-500' : 'bg-emerald-500',
                      )}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[10px]">
                  <div className="flex items-center gap-1 text-zinc-500">
                    <Cpu className="w-3 h-3" />
                    <span className={cn('font-medium tabular-nums', w.cpuUsage > 80 ? 'text-red-400' : 'text-zinc-400')}>{w.cpuUsage.toFixed(0)}%</span>
                  </div>
                  <div className="flex items-center gap-1 text-zinc-500">
                    <HardDrive className="w-3 h-3" />
                    <span className={cn('font-medium tabular-nums', w.memoryUsage > 80 ? 'text-red-400' : 'text-zinc-400')}>{w.memoryUsage.toFixed(0)}%</span>
                  </div>
                  {isOnline && (
                    <WifiHigh className="w-3 h-3 text-emerald-400/50 ml-auto" />
                  )}
                </div>

                {/* Jobs processed summary */}
                {compact && (
                  <div className="flex items-center gap-1 text-[10px] text-zinc-600 pt-1 border-t border-white/[0.03]">
                    <CheckCircle className="w-3 h-3 text-emerald-500/50" />
                    <span>Load: {w.currentLoad}/{w.maxConcurrency}</span>
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Worker Detail Dialog */}
      <WorkerDetailDialog
        worker={selectedWorker}
        open={!!selectedWorker}
        onClose={handleCloseDialog}
      />
    </>
  );
}
