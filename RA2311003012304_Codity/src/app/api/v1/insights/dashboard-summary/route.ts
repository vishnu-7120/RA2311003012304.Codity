import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { generateDashboardSummary, type DashboardSummaryInput } from '@/lib/ai/service';
import { computeKpis, computeSystemHealth, getActivityFeed } from '@/lib/dashboard/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const orgId = ctx.user.organizationId!;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);

    const queueIds = (await db.queue.findMany({
      where: { project: { organizationId: orgId } },
      select: { id: true },
    })).map((q) => q.id);

    const [kpis, health, activity, avgExecAgg] = await Promise.all([
      computeKpis(orgId),
      computeSystemHealth(),
      getActivityFeed(orgId, 20),
      queueIds.length > 0
        ? db.jobExecution.aggregate({
            where: { job: { queueId: { in: queueIds } }, completedAt: { gte: midnight }, durationMs: { not: null } },
            _avg: { durationMs: true },
          })
        : Promise.resolve({ _avg: { durationMs: null } }),
    ]);

    const peakDepth = queueIds.length > 0
      ? (await db.queue.aggregate({ where: { id: { in: queueIds } }, _max: { peakQueueSize: true } }))._max.peakQueueSize || 0
      : 0;

    const totalToday = kpis.completed24h + kpis.failed24h;
    const successRate = totalToday > 0 ? (kpis.completed24h / totalToday) * 100 : 100;

    const healthComponents: DashboardSummaryInput['healthComponents'] = Object.entries(health).map(([key, val]) => ({
      component: key,
      status: String(val),
    }));

    const input: DashboardSummaryInput = {
      totalJobs: kpis.totalJobs,
      runningJobs: kpis.runningJobs,
      completed24h: kpis.completed24h,
      failed24h: kpis.failed24h,
      pendingJobs: kpis.pendingJobs,
      deadLetter: kpis.deadLetter,
      workersOnline: kpis.workersOnline,
      systemHealth: kpis.systemHealth,
      successRate,
      avgWaitTimeMs: kpis.avgWaitTimeMs,
      avgExecutionMs: Math.round(avgExecAgg._avg.durationMs || 0),
      peakQueueDepth: peakDepth,
      healthComponents,
      recentActivity: activity.map((a) => ({ message: a.message, severity: a.severity, timestamp: a.timestamp })),
    };

    const summary = await generateDashboardSummary(input);
    return ok({ summary, generatedAt: new Date().toISOString(), metrics: kpis });
  } catch (err) {
    return fail(err);
  }
}
