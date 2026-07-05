import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { optimizeSchedules, type ScheduleOptimizerInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const orgId = ctx.user.organizationId!;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);

    const queueIds = (await db.queue.findMany({
      where: { project: { organizationId: orgId } },
      select: { id: true, name: true },
    }));

    const schedules = await db.scheduledJob.findMany({
      where: { queue: { project: { organizationId: orgId } } },
      include: { queue: { select: { name: true } } },
    });

    const queueStats = await Promise.all(queueIds.map(async (q) => {
      const [avgExec, peakDepth, jobsToday] = await Promise.all([
        db.jobExecution.aggregate({
          where: { job: { queueId: q.id }, status: 'COMPLETED', completedAt: { gte: midnight }, durationMs: { not: null } },
          _avg: { durationMs: true },
        }),
        db.queue.findUnique({ where: { id: q.id }, select: { peakQueueSize: true } }),
        db.job.count({ where: { queueId: q.id, status: 'COMPLETED', completedAt: { gte: midnight } } }),
      ]);
      return {
        queueName: q.name,
        avgExecutionMs: Math.round(avgExec._avg.durationMs || 0),
        peakDepth: peakDepth?.peakQueueSize || 0,
        jobsCompletedToday: jobsToday,
      };
    }));

    const input: ScheduleOptimizerInput = {
      schedules: schedules.map((s) => ({
        name: s.name,
        queueName: s.queue?.name || 'unknown',
        triggerDescription: s.cronExpression || (s.intervalMs ? `every ${s.intervalMs}ms` : s.scheduledAt ? `once at ${s.scheduledAt.toISOString()}` : 'manual'),
        status: s.status,
        nextRunAt: s.nextRunAt?.toISOString() || null,
        lastRunAt: s.lastRunAt?.toISOString() || null,
      })),
      queueStats,
    };

    const result = await optimizeSchedules(input);
    return ok({ ...result, generatedAt: new Date().toISOString(), totalSchedules: schedules.length });
  } catch (err) {
    return fail(err);
  }
}
