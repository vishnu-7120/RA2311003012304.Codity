import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { generateFailureSummary, type AISummaryInput } from '@/lib/ai/service';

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
    const ids = queueIds.map((q) => q.id);

    const [failedToday, totalToday, failedJobs, workerStats, dlqCount] = await Promise.all([
      db.job.count({ where: { queueId: { in: ids }, status: 'FAILED', updatedAt: { gte: midnight } } }),
      db.job.count({ where: { queueId: { in: ids }, status: { in: ['COMPLETED', 'FAILED'] }, updatedAt: { gte: midnight } } }),
      db.job.findMany({
        where: { queueId: { in: ids }, status: 'FAILED', updatedAt: { gte: midnight } },
        include: { queue: { select: { name: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      }),
      db.worker.findMany({
        select: { name: true, status: true, cpuUsage: true, memoryUsage: true, currentLoad: true, maxConcurrency: true },
      }),
      db.deadLetterQueue.count({ where: { job: { queueId: { in: ids } }, failedAt: { gte: midnight } } }),
    ]);

    const queueMap = new Map(queueIds.map((q) => [q.id, q.name]));

    const dlqEntries = await db.deadLetterQueue.findMany({
      where: { jobId: { in: failedJobs.map((j) => j.id) } },
      select: { jobId: true, errorMessage: true, stackTrace: true },
    });
    const dlqByJob = new Map(dlqEntries.map((d) => [d.jobId, d]));

    const jobExecutions = await Promise.all(
      failedJobs.map((j) =>
        db.jobExecution.findMany({
          where: { jobId: j.id },
          orderBy: { startedAt: 'desc' },
          take: 5,
          select: { status: true, durationMs: true, error: true, startedAt: true, completedAt: true, workerId: true },
        })
      )
    );
    const execByJob = new Map(failedJobs.map((j, i) => [j.id, jobExecutions[i]]));

    const workerMap = new Map(
      (await db.worker.findMany({ select: { id: true, name: true } })).map((w) => [w.id, w.name])
    );

    const queueMetricsMap = new Map<string, { depth: number; errorRate: number; avgExecutionMs: number }>();
    await Promise.all(queueIds.map(async (q) => {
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
      queueMetricsMap.set(q.id, {
        depth,
        errorRate: totalQ > 0 ? (failedTodayQ / totalQ) * 100 : 0,
        avgExecutionMs: Math.round(avgExec._avg.durationMs || 0),
      });
    }));

    const input: AISummaryInput = {
      failedToday,
      totalToday,
      failures: failedJobs.map((j) => {
        const execs = execByJob.get(j.id) || [];
        const dlq = dlqByJob.get(j.id);
        return {
          jobId: j.id,
          queueName: j.queue?.name || 'unknown',
          errorMessage: j.errorMessage || 'No error message recorded',
          attemptCount: j.attemptCount,
          createdAt: j.createdAt.toISOString(),
          executions: execs.map((e) => ({
            status: e.status,
            durationMs: e.durationMs,
            error: (() => {
              if (!e.error) return null;
              try {
                const parsed = typeof e.error === 'string' ? JSON.parse(e.error) : e.error;
                return { message: parsed.message || '', stackTrace: parsed.stackTrace || '' };
              } catch { return null; }
            })(),
            startedAt: e.startedAt.toISOString(),
            completedAt: e.completedAt?.toISOString() || null,
            workerId: e.workerId,
          })),
          dlqEntry: dlq ? { errorMessage: dlq.errorMessage, stackTrace: dlq.stackTrace } : null,
          workerName: (() => {
            const firstExec = execs.find((e) => e.workerId && workerMap.has(e.workerId));
            return firstExec && firstExec.workerId ? workerMap.get(firstExec.workerId) || null : null;
          })(),
          queueMetrics: queueMetricsMap.get(j.queueId) || null,
        };
      }),
      workerStats: workerStats.map((w) => ({
        name: w.name,
        status: w.status,
        cpuUsage: w.cpuUsage,
        memoryUsage: w.memoryUsage,
        currentLoad: w.currentLoad,
        maxConcurrency: w.maxConcurrency,
      })),
      dlqEntries: dlqCount,
    };

    const summary = await generateFailureSummary(input);
    return ok({
      summary,
      generatedAt: new Date().toISOString(),
      metrics: { failedToday, totalToday, failureRate: totalToday > 0 ? (failedToday / totalToday) * 100 : 0 },
    });
  } catch (err) {
    return fail(err);
  }
}
