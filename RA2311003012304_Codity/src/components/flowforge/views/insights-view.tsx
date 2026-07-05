'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Loader2 } from 'lucide-react';
import {
  Sparkle, TrendUp, WarningCircle, ChartBar,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { AiFailureSummary } from '../widgets/ai-failure-summary';
import { AiEnhancedRecommendations } from '../widgets/ai-enhanced-recommendations';
import type { InsightsSummary } from '@/types/flowforge';

export function InsightsView() {
  const { data, isLoading } = useQuery({
    queryKey: ['insights'],
    queryFn: () => apiClient.get<InsightsSummary>('/api/v1/insights/summary'),
    refetchInterval: 60_000,
  });

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>;
  if (!data) return null;

  return (
    <div className="p-5 space-y-5">
      {/* AI Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AiFailureSummary />
        <AiEnhancedRecommendations />
      </div>

      {/* Today's Summary */}
      <div className="enterprise-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <ChartBar className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[13px] font-semibold text-zinc-200">Today&apos;s Summary</h3>
                <Sparkle className="w-3 h-3 text-blue-400" weight="fill" />
              </div>
              <p className="text-[10px] text-zinc-500">Operational metrics overview</p>
            </div>
          </div>
          <span className="text-[10px] text-zinc-500 font-medium bg-white/[0.03] px-2 py-1 rounded-md border border-white/[0.04] tabular-nums">
            {new Date(data.date).toLocaleDateString()}
          </span>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
            <SummaryStat label="Jobs Processed" value={data.jobsProcessed} />
            <SummaryStat label="Success Rate" value={`${data.successRate.toFixed(1)}%`} good={data.successRate > 90} />
            <SummaryStat label="Avg Exec Time" value={`${(data.avgExecutionMs / 1000).toFixed(2)}s`} />
            <SummaryStat label="Peak Queue Depth" value={data.peakQueueDepth} />
            <SummaryStat label="Worker Uptime" value={`${data.workerUptime.toFixed(1)}%`} good={data.workerUptime > 90} />
            <SummaryStat label="Retry Rate" value={`${data.retryRate.toFixed(1)}%`} good={data.retryRate < 30} />
            <SummaryStat label="DLQ Entries" value={data.dlqEntries} good={data.dlqEntries < 10} />
          </div>
        </div>
      </div>

      {/* Rankings */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {data.topWorker && (
          <RankingCard
            title="Top Worker"
            icon={TrendUp}
            items={[{ label: data.topWorker.name, value: `${data.topWorker.completions} completions`, sub: `${data.topWorker.errorRate.toFixed(1)}% error rate` }]}
            color="text-emerald-400"
            bg="bg-emerald-500/10"
          />
        )}
        {data.slowestQueue && (
          <RankingCard
            title="Slowest Queue"
            icon={WarningCircle}
            items={[{ label: data.slowestQueue.name, value: `${(data.slowestQueue.avgExecutionMs / 1000).toFixed(2)}s avg`, sub: 'highest avg execution time' }]}
            color="text-amber-400"
            bg="bg-amber-500/10"
          />
        )}
        {data.mostFailedQueue && (
          <RankingCard
            title="Most Failed Queue"
            icon={WarningCircle}
            items={[{ label: data.mostFailedQueue.name, value: `${data.mostFailedQueue.failureRate.toFixed(1)}% failure`, sub: 'highest failure rate' }]}
            color="text-red-400"
            bg="bg-red-500/10"
          />
        )}
        {data.busiestQueue && (
          <RankingCard
            title="Busiest Queue"
            icon={TrendUp}
            items={[{ label: data.busiestQueue.name, value: `${data.busiestQueue.throughput} jobs`, sub: 'most throughput today' }]}
            color="text-cyan-400"
            bg="bg-cyan-500/10"
          />
        )}
      </div>
    </div>
  );
}

function SummaryStat({ label, value, good }: { label: string; value: string | number; good?: boolean }) {
  return (
    <div className="enterprise-card p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">{label}</p>
      <p className={cn(
        'text-xl font-bold mt-1 tabular-nums',
        good === undefined ? 'text-zinc-200' : good ? 'text-emerald-400' : 'text-red-400',
      )}>{value}</p>
    </div>
  );
}

function RankingCard({
  title, icon: Icon, items, color, bg,
}: {
  title: string; icon: React.ComponentType<{ className?: string; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' }>; items: { label: string; value: string; sub: string }[]; color: string; bg: string;
}) {
  return (
    <div className="enterprise-card p-0 overflow-hidden">
      <div className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className={cn('w-6 h-6 rounded-lg flex items-center justify-center', bg)}>
            <Icon className={cn('w-3 h-3', color)} weight="fill" />
          </div>
          <h3 className="text-[10px] font-bold text-zinc-300 uppercase tracking-[0.06em]">{title}</h3>
        </div>
        {items.map((it, i) => (
          <div key={i}>
            <p className={cn('text-sm font-bold', color)}>{it.label}</p>
            <p className="text-xs text-zinc-300 mt-0.5 font-medium">{it.value}</p>
            <p className="text-[10px] text-zinc-500 mt-0.5">{it.sub}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
