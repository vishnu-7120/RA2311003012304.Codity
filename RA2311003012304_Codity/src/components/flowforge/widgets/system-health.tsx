'use client';

import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { Globe, Database, Clock, ComputerTower, HardDrive, Memory, Cpu } from '@phosphor-icons/react';
import type { SystemHealth } from '@/types/flowforge';

interface Props {
  health?: SystemHealth;
}

const STATUS_META: Record<string, { color: string; bg: string; bar: string; label: string; score: number }> = {
  HEALTHY: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', bar: 'bg-emerald-400', label: 'Healthy', score: 100 },
  ACTIVE: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', bar: 'bg-emerald-400', label: 'Active', score: 100 },
  SLOW: { color: 'text-amber-400', bg: 'bg-amber-500/10', bar: 'bg-amber-400', label: 'Slow', score: 50 },
  DEGRADED: { color: 'text-amber-400', bg: 'bg-amber-500/10', bar: 'bg-amber-400', label: 'Degraded', score: 50 },
  WARNING: { color: 'text-amber-400', bg: 'bg-amber-500/10', bar: 'bg-amber-400', label: 'Warning', score: 50 },
  STANDBY: { color: 'text-zinc-400', bg: 'bg-zinc-500/10', bar: 'bg-zinc-500', label: 'Standby', score: 25 },
  DOWN: { color: 'text-red-400', bg: 'bg-red-500/10', bar: 'bg-red-400', label: 'Down', score: 0 },
  UNAVAILABLE: { color: 'text-red-400', bg: 'bg-red-500/10', bar: 'bg-red-400', label: 'Unavailable', score: 0 },
  CRITICAL: { color: 'text-red-500', bg: 'bg-red-500/10', bar: 'bg-red-500', label: 'Critical', score: 0 },
};

function CircularGauge({ score, size = 40, strokeWidth = 3 }: { score: number; size?: number; strokeWidth?: number }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (score / 100) * circumference;

  const getColor = (s: number) => {
    if (s >= 80) return { stroke: '#10b981', bg: '#10b98120' };
    if (s >= 40) return { stroke: '#f59e0b', bg: '#f59e0b20' };
    return { stroke: '#ef4444', bg: '#ef444420' };
  };

  const { stroke, bg } = getColor(score);

  return (
    <svg width={size} height={size} className="transform -rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={bg}
        strokeWidth={strokeWidth}
      />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 1, ease: [0.25, 0.1, 0.25, 1] }}
        strokeDasharray={circumference}
      />
    </svg>
  );
}

function LatencyIndicator({ latency }: { latency?: number }) {
  if (latency === undefined) return null;

  const getColor = (ms: number) => {
    if (ms < 50) return 'text-emerald-400';
    if (ms < 200) return 'text-amber-400';
    return 'text-red-400';
  };

  return (
    <span className={cn('text-[10px] font-mono tabular-nums', getColor(latency))}>
      {latency}ms
    </span>
  );
}

export function SystemHealthPanel({ health }: Props) {
  const items = [
    { label: 'API', value: health?.api || '—', icon: Globe },
    { label: 'Database', value: health?.database || '—', icon: Database },
    { label: 'Scheduler', value: health?.scheduler || '—', icon: Clock },
    { label: 'Worker Service', value: health?.workerService || '—', icon: ComputerTower },
    { label: 'Storage', value: health?.storage || '—', icon: HardDrive },
    { label: 'Memory', value: health?.memory || '—', icon: Memory },
    { label: 'CPU', value: health?.cpu || '—', icon: Cpu },
  ];

  const avgScore = Math.round(
    items.reduce((s, i) => s + (STATUS_META[i.value]?.score ?? 0), 0) / items.length,
  );

  return (
    <div className="space-y-4">
      {/* Overall Score with Circular Gauge */}
      <div className="flex items-center gap-4">
        <div className="relative">
          <CircularGauge score={avgScore} size={56} strokeWidth={4} />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={cn(
              'text-sm font-bold tabular-nums',
              avgScore >= 80 ? 'text-emerald-400' : avgScore >= 40 ? 'text-amber-400' : 'text-red-400',
            )}>
              {avgScore}
            </span>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold text-zinc-200">Overall Health</p>
          <p className="text-[10px] text-zinc-500">
            {avgScore >= 80 ? 'All systems operational' : avgScore >= 40 ? 'Some issues detected' : 'Critical issues'}
          </p>
        </div>
      </div>

      {/* Service List */}
      <div className="space-y-1">
        {items.map((item, i) => {
          const Icon = item.icon;
          const meta = STATUS_META[item.value] || STATUS_META.UNAVAILABLE;
          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.03, duration: 0.2 }}
              className="flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-white/[0.02] transition-colors group/row"
            >
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <Icon className="w-3.5 h-3.5 text-zinc-500 group-hover/row:text-zinc-400 transition-colors" />
                  {/* Status dot */}
                  <span className={cn(
                    'absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-surface-elevated',
                    meta.score >= 80 ? 'bg-emerald-400' : meta.score >= 40 ? 'bg-amber-400' : 'bg-red-400',
                  )} />
                </div>
                <span className="text-xs font-medium text-zinc-300">{item.label}</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-16 h-1.5 bg-white/[0.04] rounded-full overflow-hidden hidden sm:block">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${meta.score}%` }}
                    transition={{ duration: 0.6, delay: i * 0.05 }}
                    className={cn('h-full rounded-full', meta.bar)}
                  />
                </div>
                <span className={cn(
                  'text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md min-w-[60px] text-center',
                  meta.bg, meta.color,
                )}>
                  {meta.label}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
