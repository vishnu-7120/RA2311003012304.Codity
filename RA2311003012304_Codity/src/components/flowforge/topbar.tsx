'use client';

import { MagnifyingGlass, Command, Bell, House, CaretRight, WifiHigh } from '@phosphor-icons/react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useAuthStore } from '@/lib/stores/auth-store';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { ViewKey } from './app-shell';

const VIEW_TITLES: Record<ViewKey, { title: string; subtitle: string; section: string }> = {
  dashboard: { title: 'Mission Control', subtitle: 'Real-time operational overview', section: 'Operations' },
  jobs: { title: 'Jobs', subtitle: 'Monitor and manage job executions', section: 'Operations' },
  queues: { title: 'Queues', subtitle: 'Queue health, configuration, and metrics', section: 'Operations' },
  workers: { title: 'Workers', subtitle: 'Worker pool status and utilization', section: 'Operations' },
  schedules: { title: 'Schedules', subtitle: 'Cron and interval-based job schedules', section: 'Operations' },
  dlq: { title: 'Dead Letter Queue', subtitle: 'Permanently failed jobs awaiting review', section: 'Monitoring' },
  audit: { title: 'Audit Trail', subtitle: 'Immutable record of all operations', section: 'Monitoring' },
  notifications: { title: 'Notifications', subtitle: 'Alerts and operational notifications', section: 'Monitoring' },
  insights: { title: 'AI Insights', subtitle: 'Operational intelligence and recommendations', section: 'Intelligence' },
  projects: { title: 'Projects', subtitle: 'Project lifecycle and configuration', section: 'Management' },
  settings: { title: 'Settings', subtitle: 'Account and organization preferences', section: 'Management' },
};

interface TopbarProps {
  view: ViewKey;
}

export function Topbar({ view }: TopbarProps) {
  const user = useAuthStore((s) => s.user);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const meta = VIEW_TITLES[view];

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const { data: searchResults, isFetching } = useQuery({
    queryKey: ['search', search],
    queryFn: () => apiClient.get<{ jobs: any[]; workers: any[]; queues: any[]; projects: any[] }>(
      `/api/v1/dashboard/search?q=${encodeURIComponent(search)}`,
    ),
    enabled: search.length > 0,
  });

  const allResults = [
    ...(searchResults?.jobs?.map((r: any) => ({ ...r, _type: 'Job' })) ?? []),
    ...(searchResults?.workers?.map((r: any) => ({ ...r, _type: 'Worker' })) ?? []),
    ...(searchResults?.queues?.map((r: any) => ({ ...r, _type: 'Queue' })) ?? []),
    ...(searchResults?.projects?.map((r: any) => ({ ...r, _type: 'Project' })) ?? []),
  ];

  useEffect(() => {
    setSelectedIndex(0);
  }, [search]);

  useEffect(() => {
    if (searchOpen) setSearch('');
  }, [searchOpen]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, allResults.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
    }
  }

  const resultColors: Record<string, string> = {
    Job: 'text-blue-400',
    Worker: 'text-emerald-400',
    Queue: 'text-amber-400',
    Project: 'text-purple-400',
  };

  return (
    <header className="h-12 border-b border-white/[0.05] bg-surface/80 backdrop-blur-xl flex items-center justify-between px-5 flex-shrink-0">
      {/* Left: Breadcrumb + Title */}
      <motion.div
        key={view}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15 }}
        className="flex items-center gap-2"
      >
        {/* Breadcrumb */}
        <div className="hidden sm:flex items-center gap-1 text-[11px] text-zinc-500">
          <House className="w-3 h-3" />
          <CaretRight className="w-3 h-3 text-zinc-600" />
          <span className="text-zinc-400">{meta.section}</span>
          <CaretRight className="w-3 h-3 text-zinc-600" />
          <span className="text-zinc-300 font-medium">{meta.title}</span>
        </div>
        {/* Mobile: just title */}
        <div className="sm:hidden">
          <h1 className="text-sm font-bold tracking-tight text-white">{meta.title}</h1>
        </div>
      </motion.div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {/* Search */}
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 bg-white/[0.03] border border-white/[0.06] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] transition-all rounded-lg gap-2"
            >
              <MagnifyingGlass className="w-3.5 h-3.5" />
              <span className="hidden md:inline text-xs">Search...</span>
              <div className="hidden md:flex items-center gap-0.5">
                <kbd className="kbd"><Command className="w-2.5 h-2.5" /></kbd>
                <kbd className="kbd">K</kbd>
              </div>
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] max-w-lg rounded-2xl shadow-2xl shadow-black/40">
            <DialogHeader>
              <DialogTitle className="text-zinc-100 text-sm font-bold">Global Search</DialogTitle>
            </DialogHeader>
            <div className="relative">
              <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <Input
                autoFocus
                placeholder="Search jobs, workers, queues, projects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleKeyDown}
                className="bg-white/[0.03] border-white/[0.06] pl-10 h-10 text-sm focus:border-blue-500/40 focus:ring-blue-500/10 rounded-xl"
              />
            </div>
            <div ref={resultsRef} className="max-h-72 overflow-y-auto space-y-0.5 -mx-2 px-2">
              {isFetching && (
                <div className="flex items-center justify-center py-8">
                  <div className="w-4 h-4 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin" />
                </div>
              )}
              {allResults.length > 0 && (
                <AnimatePresence>
                  {allResults.map((item: any, i: number) => (
                    <motion.div
                      key={item.id + i}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition-all',
                        i === selectedIndex ? 'bg-blue-500/10 text-zinc-100' : 'hover:bg-white/[0.03] text-zinc-300',
                      )}
                      onClick={() => setSearchOpen(false)}
                    >
                      <span className={cn('text-[10px] font-bold uppercase tracking-wider w-14 flex-shrink-0', resultColors[item._type])}>
                        {item._type}
                      </span>
                      <span className="text-sm font-medium flex-1 truncate">{item.name || item.id?.slice(0, 12)}</span>
                      {item.status && (
                        <span className={cn(
                          'text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded',
                          item.status === 'COMPLETED' || item.status === 'ONLINE' || item.status === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-amber-500/10 text-amber-400',
                        )}>
                          {item.status}
                        </span>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
              {search && !isFetching && allResults.length === 0 && (
                <p className="text-sm text-zinc-500 text-center py-8">No results found for &quot;{search}&quot;</p>
              )}
            </div>
            <div className="flex items-center gap-4 text-[10px] text-zinc-600 border-t border-white/[0.05] pt-3 mt-1">
              <span><kbd className="kbd">↑↓</kbd> Navigate</span>
              <span><kbd className="kbd">⏎</kbd> Open</span>
              <span><kbd className="kbd">Esc</kbd> Close</span>
            </div>
          </DialogContent>
        </Dialog>

        {/* Notifications */}
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] relative">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-400 rounded-full ring-2 ring-surface" />
        </Button>

        {/* Connection Status */}
        <div className="hidden md:flex items-center gap-1.5 text-[10px] text-zinc-500">
          <WifiHigh className="w-3.5 h-3.5 text-emerald-400" />
          <span className="font-medium">Connected</span>
        </div>

        {/* Organization Badge */}
        <div className="hidden lg:flex items-center">
          <div className="h-6 px-2.5 rounded-md bg-white/[0.03] border border-white/[0.06] flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
              {user?.organizationName || user?.organizationSlug || 'Personal'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
