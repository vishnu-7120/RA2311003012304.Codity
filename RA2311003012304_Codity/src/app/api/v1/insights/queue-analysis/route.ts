import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { analyzeQueueHealth, type QueueHealthInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const orgId = ctx.user.organizationId!;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);

    const queueIds = await db.queue.findMany({
      where: { project: { organizationId: orgId } },
      select: { id: true, name: true, concurrency: true, timeoutSeconds: true, maxRetries: true, peakQueueSize: true, status: true },
    });

    const queuesData = await Promise.all(queueIds.map(async (q) => {
      const [depth, completedToday, failedTodayQ, avgExec] = await Promise.all([
        db.job.count({ where: { queueId: q.id, status: 'QUEUED' } }),
        db.job.count({ where: { queueId: q.id, status: 'COMPLETED', completedAt: { gte: midnight } } }),
        db.job.count({ where: { queueId: q.id, status: 'FAILED', completedAt: { gte: midnight } } }),
        db.jobExecution.aggregate({
          where: { job: { queueId: q.id }, status: 'COMPLETED', completedAt: { gte: midnight }, durationMs: { not: null } },
          _avg: { durationMs: true },
        }),
      ]);
      const totalQ = completedToday + failedTodayQ;
      return {
        name: q.name,
        depth,
        jobsCompletedToday: completedToday,
        jobsFailedToday: failedTodayQ,
        avgExecutionMs: Math.round(avgExec._avg.durationMs || 0),
        errorRate: totalQ > 0 ? (failedTodayQ / totalQ) * 100 : 0,
        concurrency: q.concurrency,
        timeoutSeconds: q.timeoutSeconds,
        maxRetries: q.maxRetries,
        peakQueueSize: q.peakQueueSize,
        status: q.status,
      };
    }));

    const input: QueueHealthInput = { queues: queuesData };
    const result = await analyzeQueueHealth(input);
    return ok({ ...result, generatedAt: new Date().toISOString(), totalQueues: queueIds.length });
  } catch (err) {
    return fail(err);
  }
}
