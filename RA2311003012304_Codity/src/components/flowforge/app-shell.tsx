'use client';

import { useState } from 'react';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { DashboardView } from './views/dashboard-view';
import { JobsView } from './views/jobs-view';
import { QueuesView } from './views/queues-view';
import { WorkersView } from './views/workers-view';
import { SchedulesView } from './views/schedules-view';
import { AuditView } from './views/audit-view';
import { NotificationsView } from './views/notifications-view';
import { InsightsView } from './views/insights-view';
import { ProjectsView } from './views/projects-view';
import { DlqView } from './views/dlq-view';
import { SettingsView } from './views/settings-view';
import { motion, AnimatePresence } from 'framer-motion';

export type ViewKey =
  | 'dashboard'
  | 'jobs'
  | 'queues'
  | 'workers'
  | 'schedules'
  | 'dlq'
  | 'audit'
  | 'notifications'
  | 'insights'
  | 'projects'
  | 'settings';

const VIEW_COMPONENTS: Record<ViewKey, React.ComponentType> = {
  dashboard: DashboardView,
  jobs: JobsView,
  queues: QueuesView,
  workers: WorkersView,
  schedules: SchedulesView,
  dlq: DlqView,
  audit: AuditView,
  notifications: NotificationsView,
  insights: InsightsView,
  projects: ProjectsView,
  settings: SettingsView,
};

const pageVariants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

export function AppShell() {
  const [view, setView] = useState<ViewKey>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const ViewComponent = VIEW_COMPONENTS[view];

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar
        view={view}
        onView={setView}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar view={view} />
        <main className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              variants={pageVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.15, ease: [0.25, 0.1, 0.25, 1] }}
            >
              <ViewComponent />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
