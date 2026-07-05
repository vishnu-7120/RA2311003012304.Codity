'use client';

import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { TrendUp, TrendDown, CaretRight } from '@phosphor-icons/react';
import type { ElementType } from 'react';

interface KpiCardProps {
  label: string;
  value: number | string;
  icon: ElementType;
  color?: string;
  pulse?: boolean;
  trend?: { value: number; positive: boolean };
  comparison?: { value: number; positive: boolean; label: string };
  subtitle?: string;
  span?: '1x1' | '2x1';
  accentColor?: 'blue' | 'emerald' | 'red' | 'amber' | 'purple' | 'cyan' | 'orange' | 'zinc';
  sparklineData?: number[];
  onClick?: () => void;
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (!data || data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const width = 60;
  const height = 20;
  const padding = 2;

  const points = data.map((v, i) => {
    const x = padding + (i / (data.length - 1)) * (width - padding * 2);
    const y = height - padding - ((v - min) / range) * (height - padding * 2);
    return `${x},${y}`;
  }).join(' ');

  const gradientId = `sparkline-${color.replace(/[^a-z]/g, '')}`;

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color === 'emerald' ? '#10b981' : color === 'blue' ? '#3b82f6' : color === 'red' ? '#ef4444' : color === 'amber' ? '#f59e0b' : color === 'purple' ? '#a855f7' : color === 'cyan' ? '#06b6d4' : color === 'orange' ? '#f97316' : '#71717a'} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color === 'emerald' ? '#10b981' : color === 'blue' ? '#3b82f6' : color === 'red' ? '#ef4444' : color === 'amber' ? '#f59e0b' : color === 'purple' ? '#a855f7' : color === 'cyan' ? '#06b6d4' : color === 'orange' ? '#f97316' : '#71717a'} stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon
        points={`${padding},${height} ${points} ${width - padding},${height}`}
        fill={`url(#${gradientId})`}
      />
      <polyline
        points={points}
        fill="none"
        stroke={color === 'emerald' ? '#10b981' : color === 'blue' ? '#3b82f6' : color === 'red' ? '#ef4444' : color === 'amber' ? '#f59e0b' : color === 'purple' ? '#a855f7' : color === 'cyan' ? '#06b6d4' : color === 'orange' ? '#f97316' : '#71717a'}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ACCENT_COLORS = {
  blue: 'border-l-blue-500',
  emerald: 'border-l-emerald-500',
  red: 'border-l-red-500',
  amber: 'border-l-amber-500',
  purple: 'border-l-purple-500',
  cyan: 'border-l-cyan-500',
  orange: 'border-l-orange-500',
  zinc: 'border-l-zinc-500',
};

export function KpiCard({
  label,
  value,
  icon: Icon,
  color = 'text-zinc-300',
  pulse,
  trend,
  comparison,
  subtitle,
  span = '1x1',
  accentColor = 'zinc',
  sparklineData,
  onClick,
}: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
      onClick={onClick}
      className={cn(
        'enterprise-card relative overflow-hidden group',
        span === '2x1' && 'col-span-2',
        'border-l-2',
        ACCENT_COLORS[accentColor],
        onClick && 'cursor-pointer hover:shadow-md hover:shadow-black/10 hover:border-white/[0.1] transition-all duration-200',
      )}
    >
      <div className="p-4">
        {/* Subtle gradient overlay on hover */}
        <div className="absolute inset-0 bg-gradient-to-br from-white/[0.015] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

        <div className="flex items-start justify-between relative z-10">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500 mb-1">{label}</p>
            <motion.p
              key={String(value)}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={cn('text-2xl font-bold tracking-tight tabular-nums', color)}
            >
              {typeof value === 'number' ? value.toLocaleString() : value}
            </motion.p>
            {subtitle && (
              <p className="text-[10px] text-zinc-500 mt-0.5">{subtitle}</p>
            )}
            {comparison && (
              <div className="flex items-center gap-1 mt-1">
                <span className={cn(
                  'text-[10px] font-semibold',
                  comparison.positive ? 'text-emerald-400' : 'text-red-400',
                )}>
                  {comparison.positive ? '+' : ''}{comparison.value}%
                </span>
                <span className="text-[10px] text-zinc-600">{comparison.label}</span>
              </div>
            )}
            {trend && (
              <div className="flex items-center gap-1 mt-1.5">
                {trend.positive ? (
                  <TrendUp className="w-3 h-3 text-emerald-400" weight="bold" />
                ) : (
                  <TrendDown className="w-3 h-3 text-red-400" weight="bold" />
                )}
                <span className={cn(
                  'text-[10px] font-semibold',
                  trend.positive ? 'text-emerald-400' : 'text-red-400',
                )}>
                  {trend.value}%
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            {/* Icon */}
            <div className="relative flex-shrink-0">
              <div className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center',
                'bg-white/[0.04] border border-white/[0.06]',
              )}>
                <Icon className={cn('w-4 h-4', color)} />
              </div>
              {pulse && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5">
                  <span className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-60" />
                  <span className="absolute inset-0 bg-emerald-400 rounded-full" />
                </span>
              )}
            </div>

            {/* Sparkline */}
            {sparklineData && sparklineData.length >= 2 && (
              <Sparkline data={sparklineData} color={accentColor} />
            )}
          </div>
        </div>
      </div>

      {/* Click indicator */}
      {onClick && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
          <CaretRight className="w-4 h-4 text-zinc-500" />
        </div>
      )}

      {/* Bottom accent line */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/[0.06] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
    </motion.div>
  );
}
