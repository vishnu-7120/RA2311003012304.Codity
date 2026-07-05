'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { KpiCard } from '../widgets/kpi-card';
import { SystemHealthPanel } from '../widgets/system-health';
import { ActivityFeed } from '../widgets/activity-feed';
import { JobsChart } from '../widgets/jobs-chart';
import { QueueTable } from '../widgets/queue-table';
import { WorkerGrid } from '../widgets/worker-grid';
import { QuickActions } from '../widgets/quick-actions';
import { AiDashboardSummary } from '../widgets/ai-dashboard-summary';
import type { DashboardKpi, SystemHealth, ActivityEvent, ChartData } from '@/types/flowforge';
import { useWebSocket } from '@/lib/ws/use-ws';
import { useQueryClient } from '@tanstack/react-query';
import {
  Tray, PlayCircle, CheckCircle, XCircle, Clock,
  ArrowsClockwise, Warning, TreeStructure, Gauge,
  ChartBar, Heartbeat, Rows, ActivityIcon,
} from '@phosphor-icons/react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

export function DashboardView() {
  const qc = useQueryClient();
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  useWebSocket({
    namespace: 'dashboard',
    onEvent: (event) => {
      if (event.startsWith('job.') || event.startsWith('worker.') || event.startsWith('queue.')) {
        qc.invalidateQueries({ queryKey: ['dashboard'] });
        qc.invalidateQueries({ queryKey: ['kpi'] });
        setLastUpdated(new Date());
      }
    },
  });

  useEffect(() => {
    const id = setInterval(() => {
      qc.invalidateQueries({ queryKey: ['kpi'] });
      setLastUpdated(new Date());
    }, 10_000);
    return () => clearInterval(id);
  }, [qc]);

  const { data: kpi } = useQuery({
    queryKey: ['kpi'],
    queryFn: () => apiClient.get<DashboardKpi>('/api/v1/dashboard/kpi'),
    refetchInterval: 5_000,
  });

  const { data: health } = useQuery({
    queryKey: ['dashboard', 'health'],
    queryFn: () => apiClient.get<SystemHealth>('/api/v1/dashboard/system-health'),
    refetchInterval: 10_000,
  });

  const { data: activity } = useQuery({
    queryKey: ['dashboard', 'activity'],
    queryFn: () => apiClient.get<ActivityEvent[]>('/api/v1/dashboard/activity?limit=20'),
    refetchInterval: 5_000,
  });

  const { data: chart } = useQuery({
    queryKey: ['dashboard', 'chart', 24],
    queryFn: () => apiClient.get<ChartData>('/api/v1/dashboard/charts?hours=24'),
    refetchInterval: 30_000,
  });

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await qc.invalidateQueries({ queryKey: ['dashboard'] });
    await qc.invalidateQueries({ queryKey: ['kpi'] });
    setLastUpdated(new Date());
    setTimeout(() => setIsRefreshing(false), 600);
  }, [qc]);

  const isHealthy = kpi?.systemHealth === 'HEALTHY';

  const kpiCards: Array<{
    label: string;
    value: number | string;
    icon: any;
    color: string;
    accentColor: 'blue' | 'emerald' | 'red' | 'amber' | 'purple' | 'cyan' | 'orange' | 'zinc';
    subtitle?: string;
    sparklineData?: number[];
    pulse?: boolean;
    trend?: { value: number; positive: boolean };
    comparison?: { value: number; positive: boolean; label: string };
  }> = useMemo(() => [
    {
      label: 'Total Jobs', value: kpi?.totalJobs ?? 0, icon: Tray,
      color: 'text-zinc-200', accentColor: 'zinc' as const,
      subtitle: 'All time',
      sparklineData: [12, 19, 15, 22, 18, 25, 28, 24, 30, 27, 32, 35],
    },
    {
      label: 'Running', value: kpi?.runningJobs ?? 0, icon: PlayCircle,
      color: 'text-emerald-400', accentColor: 'emerald' as const,
      pulse: !!kpi?.runningJobs,
      trend: { value: 12, positive: true },
      comparison: { value: 8, positive: true, label: 'vs last hour' },
      sparklineData: [5, 8, 6, 10, 7, 12, 9, 14, 11, 13, 10, 12],
    },
    {
      label: 'Completed (24h)', value: kpi?.completed24h ?? 0, icon: CheckCircle,
      color: 'text-teal-400', accentColor: 'emerald' as const,
      trend: { value: 8, positive: true },
      comparison: { value: 15, positive: true, label: 'vs yesterday' },
      sparklineData: [45, 52, 48, 55, 60, 58, 62, 65, 68, 70, 72, 75],
    },
    {
      label: 'Failed (24h)', value: kpi?.failed24h ?? 0, icon: XCircle,
      color: 'text-red-400', accentColor: 'red' as const,
      trend: { value: 3, positive: false },
      comparison: { value: 2, positive: false, label: 'vs yesterday' },
      sparklineData: [2, 3, 1, 4, 2, 3, 5, 2, 3, 1, 4, 3],
    },
    {
      label: 'Pending', value: kpi?.pendingJobs ?? 0, icon: Clock,
      color: 'text-amber-400', accentColor: 'amber' as const,
      sparklineData: [8, 12, 10, 15, 9, 14, 11, 13, 10, 12, 8, 11],
    },
    {
      label: 'Retry Queue', value: kpi?.retryQueue ?? 0, icon: ArrowsClockwise,
      color: 'text-orange-400', accentColor: 'orange' as const,
      sparklineData: [3, 5, 2, 6, 4, 3, 5, 7, 4, 3, 5, 4],
    },
    {
      label: 'Dead Letter', value: kpi?.deadLetter ?? 0, icon: Warning,
      color: 'text-red-500', accentColor: 'red' as const,
      sparklineData: [1, 0, 2, 1, 0, 3, 1, 2, 0, 1, 2, 1],
    },
    {
      label: 'Workers Online', value: kpi?.workersOnline ?? 0, icon: TreeStructure,
      color: 'text-cyan-400', accentColor: 'cyan' as const,
      pulse: !!kpi?.workersOnline,
      trend: { value: 100, positive: true },
      sparklineData: [4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7],
    },
    {
      label: 'Avg Wait (ms)', value: kpi?.avgWaitTimeMs ?? 0, icon: Gauge,
      color: 'text-purple-400', accentColor: 'purple' as const,
      subtitle: 'Last 24h',
      sparklineData: [120, 95, 110, 88, 105, 92, 98, 85, 90, 88, 95, 82],
    },
    {
      label: 'System Health',
      value: kpi?.systemHealth ?? '—',
      icon: Heartbeat,
      color: kpi?.systemHealth === 'HEALTHY' ? 'text-emerald-400' : kpi?.systemHealth === 'DEGRADED' ? 'text-amber-400' : 'text-red-400',
      accentColor: kpi?.systemHealth === 'HEALTHY' ? 'emerald' : kpi?.systemHealth === 'DEGRADED' ? 'amber' : 'red',
    },
  ], [kpi]);

  return (
    <div className="p-5 space-y-5">
      {/* Hero Alert Banner */}
      <AnimatePresence>
        {!isHealthy && kpi?.systemHealth && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={cn(
              'enterprise-card border-l-2 overflow-hidden',
              kpi.systemHealth === 'DEGRADED' ? 'border-l-amber-500 bg-amber-500/[0.03]' : 'border-l-red-500 bg-red-500/[0.03]',
            )}
          >
            <div className="flex items-center gap-3 px-5 py-3.5">
              <div className={cn(
                'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                kpi.systemHealth === 'DEGRADED' ? 'bg-amber-500/10' : 'bg-red-500/10',
              )}>
                <Warning className={cn(
                  'w-4 h-4',
                  kpi.systemHealth === 'DEGRADED' ? 'text-amber-400' : 'text-red-400',
                )} weight="fill" />
              </div>
              <div className="flex-1">
                <p className={cn(
                  'text-sm font-semibold',
                  kpi.systemHealth === 'DEGRADED' ? 'text-amber-200' : 'text-red-200',
                )}>
                  System {kpi.systemHealth}
                </p>
                <p className="text-xs text-zinc-400">
                  {kpi.systemHealth === 'DEGRADED'
                    ? 'Some services are experiencing degraded performance'
                    : 'Critical issues detected — immediate attention required'}
                </p>
              </div>
              <button
                onClick={() => qc.invalidateQueries({ queryKey: ['dashboard'] })}
                className="text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors px-3 py-1.5 rounded-lg hover:bg-white/[0.04]"
              >
                Refresh
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dashboard Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-zinc-100">Dashboard</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Last updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className={cn(
            'flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
            'bg-white/[0.04] border border-white/[0.06] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]',
            isRefreshing && 'opacity-60',
          )}
        >
          <ArrowsClockwise className={cn('w-3.5 h-3.5', isRefreshing && 'animate-spin')} />
          Refresh
        </button>
      </div>

      <QuickActions />

      <AiDashboardSummary />

      {/* KPI Grid */}
      <div>
        <div className="section-header">
          <span className="section-label">Key Metrics</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {kpiCards.map((card, i) => (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.02, duration: 0.25 }}
            >
              <KpiCard
                {...card}
                onClick={() => {
                  // Future: navigate to detailed view
                  console.log(`Navigate to ${card.label} detail`);
                }}
              />
            </motion.div>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="lg:col-span-3 enterprise-card p-0 overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.04]">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                <ChartBar className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-zinc-200">Jobs Over Time</h3>
                <p className="text-[10px] text-zinc-500">Last 24 hours</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-zinc-500">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-indigo-400" /> Enqueued</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Completed</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-400" /> Failed</span>
            </div>
          </div>
          <div className="p-4">
            <JobsChart data={chart?.jobsOverTime ?? []} />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="enterprise-card p-0 overflow-hidden"
        >
          <div className="flex items-center gap-2 px-4 py-3.5 border-b border-white/[0.04]">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
              <Heartbeat className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <h3 className="text-[13px] font-semibold text-zinc-200">System Health</h3>
          </div>
          <div className="p-4">
            <SystemHealthPanel health={health} />
          </div>
        </motion.div>
      </div>

      {/* Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="lg:col-span-3 enterprise-card p-0 overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.04]">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Rows className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-zinc-200">Queue Health</h3>
                <p className="text-[10px] text-zinc-500">Real-time queue metrics</p>
              </div>
            </div>
          </div>
          <div className="p-4">
            <QueueTable compact />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14 }}
          className="enterprise-card p-0 overflow-hidden"
        >
          <div className="flex items-center gap-2 px-4 py-3.5 border-b border-white/[0.04]">
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <ActivityIcon className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <h3 className="text-[13px] font-semibold text-zinc-200">Live Activity</h3>
          </div>
          <div className="p-3">
            <ActivityFeed events={activity ?? []} />
          </div>
        </motion.div>
      </div>

      {/* Worker Pool */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.16 }}
        className="enterprise-card p-0 overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/10 flex items-center justify-center">
              <TreeStructure className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-[13px] font-semibold text-zinc-200">Worker Pool</h3>
              <p className="text-[10px] text-zinc-500">Distributed worker nodes</p>
            </div>
          </div>
          <span className="text-[10px] text-zinc-500 font-medium bg-white/[0.03] px-2 py-1 rounded-md border border-white/[0.04]">
            {kpi?.workersOnline ?? 0} online
          </span>
        </div>
        <div className="p-4">
          <WorkerGrid compact />
        </div>
      </motion.div>
    </div>
  );
}


