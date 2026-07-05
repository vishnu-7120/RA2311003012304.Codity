'use client';

import {
  House,
  Tray,
  Rows,
  TreeStructure,
  Timer,
  Warning,
  Scroll,
  Bell,
  Sparkle,
  Folder,
  GearSix,
  ActivityIcon,
  CaretLeft,
  SignOut,
  Circle,
  Keyboard,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/lib/stores/auth-store';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { toast } from 'sonner';
import { useWebSocket } from '@/lib/ws/use-ws';
import { motion } from 'framer-motion';
import type { ViewKey } from './app-shell';

interface NavItem {
  key: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' }>;
  badge?: number;
  shortcut?: string;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

interface SidebarProps {
  view: ViewKey;
  onView: (v: ViewKey) => void;
  collapsed: boolean;
  onToggle: () => void;
}

const navSections: NavSection[] = [
  {
    label: 'Operations',
    items: [
      { key: 'dashboard', label: 'Mission Control', icon: House, shortcut: '1' },
      { key: 'jobs', label: 'Jobs', icon: Tray, shortcut: '2' },
      { key: 'queues', label: 'Queues', icon: Rows, shortcut: '3' },
      { key: 'workers', label: 'Workers', icon: TreeStructure, shortcut: '4' },
      { key: 'schedules', label: 'Schedules', icon: Timer, shortcut: '5' },
    ],
  },
  {
    label: 'Monitoring',
    items: [
      { key: 'dlq', label: 'Dead Letter', icon: Warning, shortcut: '6' },
      { key: 'audit', label: 'Audit Trail', icon: Scroll, shortcut: '7' },
      { key: 'notifications', label: 'Notifications', icon: Bell, shortcut: '8' },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { key: 'insights', label: 'AI Insights', icon: Sparkle, shortcut: '9' },
    ],
  },
  {
    label: 'Management',
    items: [
      { key: 'projects', label: 'Projects', icon: Folder, shortcut: '0' },
    ],
  },
];

export function Sidebar({ view, onView, collapsed, onToggle }: SidebarProps) {
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const refreshToken = useAuthStore((s) => s.refreshToken);

  const { data: unread } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiClient.get<{ count: number }>('/api/v1/notifications/unread-count'),
    refetchInterval: 30_000,
  });

  const { data: dlq } = useQuery({
    queryKey: ['dlq', 'count'],
    queryFn: () => apiClient.get<{ pagination: { total: number } }>('/api/v1/dlq?pageSize=1'),
    refetchInterval: 60_000,
    select: (d) => d?.pagination?.total ?? 0,
  });

  useWebSocket({
    namespace: 'notifications',
    onEvent: () => {},
  });

  async function handleLogout() {
    try {
      if (refreshToken) {
        await apiClient.post('/api/v1/auth/logout', { refreshToken }).catch(() => {});
      }
    } finally {
      clear();
      toast.success('Signed out');
    }
  }

  function getBadge(key: ViewKey): number | undefined {
    if (key === 'dlq') return dlq;
    if (key === 'notifications') return unread?.count;
    return undefined;
  }

  return (
    <motion.aside
      animate={{ width: collapsed ? 60 : 240 }}
      transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
      className="flex flex-col border-r border-white/[0.05] bg-surface overflow-hidden"
    >
      {/* Logo Area */}
      <div className="h-12 flex items-center justify-between px-3 border-b border-white/[0.05] flex-shrink-0">
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-sm shadow-blue-500/20">
              <ActivityIcon className="w-3.5 h-3.5 text-white" weight="bold" />
            </div>
            <span className="font-bold text-[13px] tracking-tight text-white">FlowForge</span>
          </motion.div>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04]"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <CaretLeft className={cn('w-3.5 h-3.5 transition-transform duration-200', collapsed && 'rotate-180')} />
        </Button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
        {navSections.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <div className="px-2 mb-1.5">
                <span className="section-label">{section.label}</span>
              </div>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active = view === item.key;
                const Icon = item.icon;
                const badge = getBadge(item.key);
                return (
                  <motion.button
                    key={item.key}
                    onClick={() => onView(item.key)}
                    whileTap={{ scale: 0.98 }}
                    className={cn(
                      'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150 relative group',
                      active
                        ? 'bg-blue-500/10 text-blue-400'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]',
                    )}
                    title={collapsed ? item.label : undefined}
                  >
                    {active && (
                      <motion.div
                        layoutId="nav-active"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 bg-blue-400 rounded-full"
                        transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                      />
                    )}
                    <Icon
                      className={cn('w-4 h-4 flex-shrink-0', active ? 'text-blue-400' : 'text-zinc-500 group-hover:text-zinc-300')}
                      weight={active ? 'fill' : 'regular'}
                    />
                    {!collapsed && (
                      <>
                        <span className="flex-1 text-left">{item.label}</span>
                        <div className="flex items-center gap-1.5">
                          {badge !== undefined && badge > 0 && (
                            <span className="bg-blue-500/20 text-blue-300 text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                          {item.shortcut && (
                            <kbd className="kbd opacity-0 group-hover:opacity-100 transition-opacity">{item.shortcut}</kbd>
                          )}
                        </div>
                      </>
                    )}
                    {collapsed && badge !== undefined && badge > 0 && (
                      <span className="absolute top-0.5 right-0.5 w-2 h-2 bg-blue-400 rounded-full ring-2 ring-surface" />
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-white/[0.05] p-2 space-y-0.5">
        <motion.button
          onClick={() => onView('settings')}
          whileTap={{ scale: 0.98 }}
          className={cn(
            'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150',
            view === 'settings'
              ? 'bg-blue-500/10 text-blue-400'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]',
          )}
          title={collapsed ? 'Settings' : undefined}
        >
          <GearSix className={cn('w-4 h-4', view === 'settings' ? 'text-blue-400' : 'text-zinc-500')} weight={view === 'settings' ? 'fill' : 'regular'} />
          {!collapsed && <span>Settings</span>}
        </motion.button>

        <motion.button
          onClick={handleLogout}
          whileTap={{ scale: 0.98 }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-zinc-400 hover:text-red-400 hover:bg-red-500/[0.06] transition-all duration-150"
          title={collapsed ? 'Sign out' : undefined}
        >
          <SignOut className="w-4 h-4" />
          {!collapsed && <span>Sign out</span>}
        </motion.button>

        {!collapsed && user && (
          <div className="pt-2 mt-1 border-t border-white/[0.05] px-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500/20 to-emerald-500/20 flex items-center justify-center text-[10px] font-bold text-blue-300 border border-white/[0.08] flex-shrink-0">
                {user.firstName?.[0]}{user.lastName?.[0]}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-zinc-200 truncate leading-tight">{user.firstName} {user.lastName}</p>
                <p className="text-[10px] text-zinc-500 truncate">{user.email}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.aside>
  );
}
