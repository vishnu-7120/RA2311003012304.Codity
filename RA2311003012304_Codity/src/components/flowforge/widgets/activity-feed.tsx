'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { Info, Warning, WarningCircle, Circle, FunnelSimple, ArrowDown, Pause, Play } from '@phosphor-icons/react';
import type { ActivityEvent } from '@/types/flowforge';

interface Props {
  events: ActivityEvent[];
}

type FilterType = 'all' | 'info' | 'warning' | 'critical';

const FILTER_OPTIONS: { key: FilterType; label: string; color: string }[] = [
  { key: 'all', label: 'All', color: 'text-zinc-400' },
  { key: 'info', label: 'Info', color: 'text-blue-400' },
  { key: 'warning', label: 'Warning', color: 'text-amber-400' },
  { key: 'critical', label: 'Critical', color: 'text-red-400' },
];

const SEVERITY_CONFIG: Record<string, { color: string; bg: string; icon: React.ComponentType<{ className?: string; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' }> }> = {
  info: { color: 'text-blue-400', bg: 'bg-blue-500/10', icon: Info },
  warning: { color: 'text-amber-400', bg: 'bg-amber-500/10', icon: Warning },
  critical: { color: 'text-red-400', bg: 'bg-red-500/10', icon: WarningCircle },
};

function timeAgo(iso: string): string {
  const s = Date.now() - new Date(iso).getTime();
  if (s < 60_000) return `${Math.round(s / 1000)}s ago`;
  if (s < 3_600_000) return `${Math.round(s / 60_000)}m ago`;
  if (s < 86_400_000) return `${Math.round(s / 3_600_000)}h ago`;
  return `${Math.round(s / 86_400_000)}d ago`;
}

function EventDetail({ event }: { event: ActivityEvent }) {
  const meta = event.metadata as Record<string, string> | undefined;
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="mt-2 pt-2 border-t border-white/[0.04] overflow-hidden"
    >
      <div className="grid grid-cols-2 gap-2 text-[10px]">
        {meta?.jobId && (
          <div>
            <span className="text-zinc-600">Job ID</span>
            <p className="text-zinc-400 font-mono truncate">{meta.jobId}</p>
          </div>
        )}
        {meta?.correlationId && (
          <div>
            <span className="text-zinc-600">Correlation ID</span>
            <p className="text-zinc-400 font-mono truncate">{meta.correlationId}</p>
          </div>
        )}
        {meta?.queueName && (
          <div>
            <span className="text-zinc-600">Queue</span>
            <p className="text-zinc-400">{meta.queueName}</p>
          </div>
        )}
        {meta?.workerId && (
          <div>
            <span className="text-zinc-600">Worker</span>
            <p className="text-zinc-400 font-mono truncate">{meta.workerId}</p>
          </div>
        )}
      </div>
      {meta?.error && (
        <div className="mt-2 p-2 bg-red-500/5 rounded-lg border border-red-500/10">
          <p className="text-[10px] text-red-400 font-mono break-all">{meta.error}</p>
        </div>
      )}
    </motion.div>
  );
}

export function ActivityFeed({ events }: Props) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return events;
    return events.filter((e) => e.severity === filter);
  }, [events, filter]);

  const filterCounts = useMemo(() => ({
    all: events.length,
    info: events.filter((e) => e.severity === 'info').length,
    warning: events.filter((e) => e.severity === 'warning').length,
    critical: events.filter((e) => e.severity === 'critical').length,
  }), [events]);

  // Auto-scroll to top when new events arrive
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [filteredEvents.length, autoScroll]);

  const scrollToTop = useCallback(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleExpand = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-zinc-500">
        <Circle className="w-8 h-8 mb-2 opacity-20" />
        <p className="text-sm font-medium">No recent activity</p>
        <p className="text-[10px] mt-0.5 text-zinc-600">Events will appear here in real-time</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Filter Tabs */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5 p-0.5 bg-white/[0.02] rounded-lg border border-white/[0.04]">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => setFilter(opt.key)}
              className={cn(
                'px-2 py-1 text-[10px] font-medium rounded-md transition-all duration-150 flex items-center gap-1',
                filter === opt.key
                  ? 'bg-white/[0.08] text-zinc-100 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]',
              )}
            >
              <span className={cn('w-1.5 h-1.5 rounded-full', opt.key === 'all' ? 'bg-zinc-500' : opt.color.replace('text-', 'bg-'))} />
              {opt.label}
              <span className="text-zinc-600">{filterCounts[opt.key]}</span>
            </button>
          ))}
        </div>

        {/* Auto-scroll toggle */}
        <button
          onClick={() => setAutoScroll((prev) => !prev)}
          className={cn(
            'flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded-md transition-all',
            autoScroll
              ? 'text-emerald-400 bg-emerald-500/10'
              : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]',
          )}
          title={autoScroll ? 'Auto-scroll enabled' : 'Auto-scroll disabled'}
        >
          {autoScroll ? <Play className="w-2.5 h-2.5" weight="fill" /> : <Pause className="w-2.5 h-2.5" />}
          Live
        </button>
      </div>

      {/* Events List */}
      <ScrollArea className="h-72" ref={scrollRef}>
        <div className="space-y-0.5 pr-2">
          <AnimatePresence initial={false}>
            {filteredEvents.map((e, i) => {
              const cfg = SEVERITY_CONFIG[e.severity] || SEVERITY_CONFIG.info;
              const Icon = cfg.icon;
              const isExpanded = expandedId === e.id;
              return (
                <motion.div
                  key={e.id + e.timestamp}
                  initial={{ opacity: 0, x: -4, height: 0 }}
                  animate={{ opacity: 1, x: 0, height: 'auto' }}
                  transition={{ delay: i * 0.01, duration: 0.2 }}
                  className="group"
                >
                  <div
                    onClick={() => toggleExpand(e.id)}
                    className={cn(
                      'flex items-start gap-2.5 py-2 px-2.5 rounded-lg transition-colors cursor-pointer',
                      'hover:bg-white/[0.02]',
                      isExpanded && 'bg-white/[0.02]',
                    )}
                  >
                    <div className={cn('w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5', cfg.bg)}>
                      <Icon className={cn('w-3 h-3', cfg.color)} weight="fill" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-zinc-200 leading-snug font-medium group-hover:text-zinc-100 transition-colors">{e.message}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={cn('text-[10px] font-semibold uppercase tracking-wider', cfg.color)}>{e.severity}</span>
                        <Circle className="w-1 h-1 text-zinc-600" weight="fill" />
                        <span className="text-[10px] text-zinc-500 font-medium">{timeAgo(e.timestamp)}</span>
                        {!!(e.metadata as Record<string, unknown>)?.jobId || !!(e.metadata as Record<string, unknown>)?.correlationId ? (
                          <>
                            <Circle className="w-1 h-1 text-zinc-700" weight="fill" />
                            <span className="text-[10px] text-zinc-600">{isExpanded ? 'Click to collapse' : 'Click to expand'}</span>
                          </>
                        ) : null}
                      </div>
                      <AnimatePresence>
                        {isExpanded && <EventDetail event={e} />}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </ScrollArea>

      {/* Scroll to top button */}
      {!autoScroll && filteredEvents.length > 5 && (
        <button
          onClick={scrollToTop}
          className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors rounded-lg hover:bg-white/[0.02]"
        >
          <ArrowDown className="w-3 h-3 rotate-180" />
          Scroll to latest
        </button>
      )}
    </div>
  );
}
