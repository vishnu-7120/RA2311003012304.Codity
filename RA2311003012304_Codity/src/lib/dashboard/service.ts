/**
 * Dashboard service — KPIs, charts, system health, activity feed, search.
 */
import { db } from '@/lib/db';
import type { DashboardKpi, SystemHealth, ActivityEvent } from '@/types/flowforge';

export async function computeKpis(organizationId: string): Promise<DashboardKpi> {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);

  const queueIds = (await db.queue.findMany({
    where: { project: { organizationId } },
    select: { id: true },
  })).map((q) => q.id);

  if (queueIds.length === 0) {
    return {
      totalJobs: 0,
      runningJobs: 0,
      completed24h: 0,
      failed24h: 0,
      pendingJobs: 0,
      retryQueue: 0,
      deadLetter: 0,
      workersOnline: 0,
      avgWaitTimeMs: 0,
      systemHealth: 'HEALTHY',
    };
  }

  const [
    totalJobs,
    runningJobs,
    completed24h,
    failed24h,
    pendingQueued,
    pendingScheduled,
    retryQueue,
    deadLetter,
    workersOnline,
    avgWaitAgg,
  ] = await Promise.all([
    db.job.count({ where: { queueId: { in: queueIds } } }),
    db.job.count({ where: { queueId: { in: queueIds }, status: 'RUNNING' } }),
    db.job.count({ where: { queueId: { in: queueIds }, status: 'COMPLETED', completedAt: { gte: yesterday } } }),
    db.job.count({ where: { queueId: { in: queueIds }, status: 'FAILED', completedAt: { gte: yesterday } } }),
    db.job.count({ where: { queueId: { in: queueIds }, status: 'QUEUED', scheduledAt: { lte: now } } }),
    db.job.count({ where: { queueId: { in: queueIds }, status: 'SCHEDULED' } }),
    db.job.count({ where: { queueId: { in: queueIds }, status: 'QUEUED', scheduledAt: { gt: now } } }),
    db.deadLetterQueue.count({ where: { job: { queueId: { in: queueIds } } } }),
    db.worker.count({ where: { status: 'ONLINE' } }),
    db.job.aggregate({
      where: { queueId: { in: queueIds }, waitTimeMs: { not: null }, completedAt: { gte: yesterday } },
      _avg: { waitTimeMs: true },
    }),
  ]);

  const failed24hRate = completed24h + failed24h > 0 ? (failed24h / (completed24h + failed24h)) * 100 : 0;
  let systemHealth: DashboardKpi['systemHealth'] = 'HEALTHY';
  if (workersOnline === 0 || failed24hRate > 30) systemHealth = 'DOWN';
  else if (failed24hRate > 10 || pendingQueued > 1000) systemHealth = 'DEGRADED';

  return {
    totalJobs,
    runningJobs,
    completed24h,
    failed24h,
    pendingJobs: pendingQueued + pendingScheduled,
    retryQueue,
    deadLetter,
    workersOnline,
    avgWaitTimeMs: Math.round(avgWaitAgg._avg.waitTimeMs || 0),
    systemHealth,
  };
}

export async function computeSystemHealth(): Promise<SystemHealth> {
  // Probe database
  let dbStatus: SystemHealth['database'] = 'HEALTHY';
  try {
    const start = Date.now();
    await db.$queryRaw`SELECT 1`;
    const elapsed = Date.now() - start;
    if (elapsed > 500) dbStatus = 'SLOW';
  } catch {
    dbStatus = 'UNAVAILABLE';
  }

  // Scheduler — assume active
  const schedulerStatus: SystemHealth['scheduler'] = 'ACTIVE';

  // Worker service health
  const onlineWorkers = await db.worker.count({ where: { status: 'ONLINE' } });
  let workerService: SystemHealth['workerService'] = 'HEALTHY';
  if (onlineWorkers === 0) workerService = 'DOWN';
  else if (onlineWorkers < 2) workerService = 'DEGRADED';

  // API health (we're serving this request, so API is up)
  const api: SystemHealth['api'] = 'HEALTHY';

  // Storage / memory / CPU — derive from workers
  const workerStats = await db.worker.aggregate({
    where: { status: 'ONLINE' },
    _avg: { cpuUsage: true, memoryUsage: true },
  });
  const avgCpu = workerStats._avg.cpuUsage || 0;
  const avgMem = workerStats._avg.memoryUsage || 0;

  let cpu: SystemHealth['cpu'] = 'HEALTHY';
  if (avgCpu > 90) cpu = 'CRITICAL';
  else if (avgCpu > 80) cpu = 'WARNING';

  let memory: SystemHealth['memory'] = 'HEALTHY';
  if (avgMem > 90) memory = 'CRITICAL';
  else if (avgMem > 80) memory = 'WARNING';

  // Storage — for MVP we don't track disk; assume healthy
  const storage: SystemHealth['storage'] = 'HEALTHY';

  return {
    api,
    database: dbStatus,
    scheduler: schedulerStatus,
    workerService,
    storage,
    memory,
    cpu,
  };
}

export async function getActivityFeed(organizationId: string, limit: number = 50): Promise<ActivityEvent[]> {
  const queueIds = (await db.queue.findMany({
    where: { project: { organizationId } },
    select: { id: true },
  })).map((q) => q.id);

  const recent = await db.job.findMany({
    where: { queueId: { in: queueIds }, status: { in: ['COMPLETED', 'FAILED', 'RUNNING'] } },
    orderBy: { updatedAt: 'desc' },
    take: limit,
    select: {
      id: true,
      status: true,
      updatedAt: true,
      type: true,
      queueId: true,
      queue: { select: { name: true } },
      errorMessage: true,
      completedAt: true,
      attemptCount: true,
    },
  });

  return recent.map((j) => {
    let severity: ActivityEvent['severity'] = 'info';
    let message = '';
    if (j.status === 'COMPLETED') {
      severity = 'info';
      message = `Job ${j.id.slice(0, 8)} completed on queue "${j.queue.name}"`;
    } else if (j.status === 'FAILED') {
      severity = 'critical';
      message = `Job ${j.id.slice(0, 8)} failed on queue "${j.queue.name}"${j.errorMessage ? `: ${j.errorMessage.slice(0, 100)}` : ''}`;
    } else {
      severity = 'info';
      message = `Job ${j.id.slice(0, 8)} running on queue "${j.queue.name}"`;
    }
    return {
      id: j.id,
      type: `job.${j.status.toLowerCase()}`,
      message,
      severity,
      timestamp: j.updatedAt.toISOString(),
      metadata: { queueId: j.queueId, queueName: j.queue.name, status: j.status },
    };
  });
}

export interface ChartData {
  jobsOverTime: Array<{ timestamp: string; completed: number; failed: number; enqueued: number }>;
  successRate: Array<{ timestamp: string; rate: number }>;
  avgExecutionTime: Array<{ timestamp: string; avgMs: number }>;
  queueDepth: Array<{ queueId: string; queueName: string; depth: number; status: string }>;
  workerUtilization: Array<{ workerId: string; workerName: string; load: number; max: number; cpu: number; memory: number }>;
}

export async function getChartData(organizationId: string, hours: number = 24): Promise<ChartData> {
  const now = new Date();
  const since = new Date(now.getTime() - hours * 60 * 60 * 1000);

  const queueIds = (await db.queue.findMany({
    where: { project: { organizationId } },
    select: { id: true, name: true, status: true },
  }));

  // Jobs over time — bucket by hour
  const buckets = new Map<string, { completed: number; failed: number; enqueued: number }>();
  for (let i = 0; i < hours; i++) {
    const ts = new Date(now.getTime() - i * 60 * 60 * 1000);
    ts.setMinutes(0, 0, 0);
    buckets.set(ts.toISOString(), { completed: 0, failed: 0, enqueued: 0 });
  }

  const [completed, failed, enqueued] = await Promise.all([
    db.job.findMany({
      where: { queueId: { in: queueIds.map((q) => q.id) }, status: 'COMPLETED', completedAt: { gte: since } },
      select: { completedAt: true },
    }),
    db.job.findMany({
      where: { queueId: { in: queueIds.map((q) => q.id) }, status: 'FAILED', completedAt: { gte: since } },
      select: { completedAt: true },
    }),
    db.job.findMany({
      where: { queueId: { in: queueIds.map((q) => q.id) }, createdAt: { gte: since } },
      select: { createdAt: true },
    }),
  ]);

  for (const j of completed) {
    if (!j.completedAt) continue;
    const ts = new Date(j.completedAt);
    ts.setMinutes(0, 0, 0);
    const k = ts.toISOString();
    const b = buckets.get(k);
    if (b) b.completed++;
  }
  for (const j of failed) {
    if (!j.completedAt) continue;
    const ts = new Date(j.completedAt);
    ts.setMinutes(0, 0, 0);
    const k = ts.toISOString();
    const b = buckets.get(k);
    if (b) b.failed++;
  }
  for (const j of enqueued) {
    const ts = new Date(j.createdAt);
    ts.setMinutes(0, 0, 0);
    const k = ts.toISOString();
    const b = buckets.get(k);
    if (b) b.enqueued++;
  }

  const jobsOverTime = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ts, v]) => ({ timestamp: ts, ...v }));

  const successRate = jobsOverTime.map((b) => {
    const total = b.completed + b.failed;
    return { timestamp: b.timestamp, rate: total > 0 ? (b.completed / total) * 100 : 100 };
  });

  // Avg execution time per hour
  const recentExecutions = await db.jobExecution.findMany({
    where: {
      job: { queueId: { in: queueIds.map((q) => q.id) } },
      startedAt: { gte: since },
      durationMs: { not: null },
    },
    select: { startedAt: true, durationMs: true },
  });
  const execBuckets = new Map<string, { sum: number; count: number }>();
  for (let i = 0; i < hours; i++) {
    const ts = new Date(now.getTime() - i * 60 * 60 * 1000);
    ts.setMinutes(0, 0, 0);
    execBuckets.set(ts.toISOString(), { sum: 0, count: 0 });
  }
  for (const e of recentExecutions) {
    const ts = new Date(e.startedAt);
    ts.setMinutes(0, 0, 0);
    const k = ts.toISOString();
    const b = execBuckets.get(k);
    if (b && e.durationMs) {
      b.sum += e.durationMs;
      b.count++;
    }
  }
  const avgExecutionTime = Array.from(execBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ts, v]) => ({ timestamp: ts, avgMs: v.count > 0 ? Math.round(v.sum / v.count) : 0 }));

  // Current queue depths
  const queueDepth = await Promise.all(
    queueIds.map(async (q) => ({
      queueId: q.id,
      queueName: q.name,
      depth: await db.job.count({ where: { queueId: q.id, status: 'QUEUED' } }),
      status: q.status,
    })),
  );

  // Worker utilization
  const workers = await db.worker.findMany({
    where: { status: 'ONLINE' },
    select: { id: true, name: true, currentLoad: true, maxConcurrency: true, cpuUsage: true, memoryUsage: true },
  });
  const workerUtilization = workers.map((w) => ({
    workerId: w.id,
    workerName: w.name,
    load: w.currentLoad,
    max: w.maxConcurrency,
    cpu: w.cpuUsage,
    memory: w.memoryUsage,
  }));

  return { jobsOverTime, successRate, avgExecutionTime, queueDepth, workerUtilization };
}
