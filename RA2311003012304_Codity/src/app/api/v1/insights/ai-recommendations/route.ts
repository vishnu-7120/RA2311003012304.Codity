import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { generateEnhancedRecommendations, type AIEnhancedRecommendationsInput } from '@/lib/ai/service';
import { computeSystemHealth } from '@/lib/dashboard/service';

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

    if (ids.length === 0) {
      const empty = await generateEnhancedRecommendations({
        successRate: 100, avgExecutionMs: 0, peakQueueDepth: 0, workerUptime: 100,
        retryRate: 0, dlqEntries: 0, workersOnline: 0, totalQueues: 0,
        queues: [], workers: [], healthComponents: [], dlqByQueue: [],
      });
      return ok({ ...empty, generatedAt: new Date().toISOString() });
    }

    const [
      completedToday, failedToday, avgExecAgg, peakDepthAgg, dlqEntries,
      workersEver, workersOnlineNow, retriedJobs, slowestQueueData,
      health, allWorkers, totalDlqEntries,
    ] = await Promise.all([
      db.job.count({ where: { queueId: { in: ids }, status: 'COMPLETED', completedAt: { gte: midnight } } }),
      db.job.count({ where: { queueId: { in: ids }, status: 'FAILED', completedAt: { gte: midnight } } }),
      db.jobExecution.aggregate({
        where: { job: { queueId: { in: ids } }, completedAt: { gte: midnight }, durationMs: { not: null } },
        _avg: { durationMs: true },
      }),
      db.queue.aggregate({ where: { id: { in: ids } }, _max: { peakQueueSize: true } }),
      db.deadLetterQueue.count({ where: { job: { queueId: { in: ids } }, failedAt: { gte: midnight } } }),
      db.worker.count(),
      db.worker.count({ where: { status: 'ONLINE' } }),
      db.job.count({ where: { queueId: { in: ids }, attemptCount: { gt: 1 }, createdAt: { gte: midnight } } }),
      (async () => {
        const queues = await Promise.all(ids.map(async (id) => {
          const q = queueIds.find((q) => q.id === id);
          const agg = await db.jobExecution.aggregate({
            where: { job: { queueId: id }, status: 'COMPLETED', completedAt: { gte: midnight }, durationMs: { not: null } },
            _avg: { durationMs: true },
          });
          return { name: q?.name || 'unknown', avgMs: agg._avg.durationMs || 0 };
        }));
        return queues.filter((q) => q.avgMs > 0).sort((a, b) => b.avgMs - a.avgMs)[0];
      })(),
      computeSystemHealth(),
      db.worker.findMany({
        select: { name: true, status: true, cpuUsage: true, memoryUsage: true, currentLoad: true, maxConcurrency: true },
      }),
      db.deadLetterQueue.count({ where: { job: { queueId: { in: ids } }, failedAt: { gte: midnight } } }),
    ]);

    const totalToday = completedToday + failedToday;
    const successRate = totalToday > 0 ? (completedToday / totalToday) * 100 : 100;
    const retryRate = completedToday > 0 ? (retriedJobs / completedToday) * 100 : 0;
    const workerUptime = workersEver > 0 ? (workersOnlineNow / workersEver) * 100 : 0;

    const busiestQueueData = await Promise.all(ids.map(async (id) => {
      const q = queueIds.find((q) => q.id === id);
      const throughput = await db.job.count({ where: { queueId: id, status: 'COMPLETED', completedAt: { gte: midnight } } });
      return { name: q?.name || 'unknown', throughput };
    }));
    const busiestQueue = busiestQueueData.sort((a, b) => b.throughput - a.throughput)[0];

    const queuesData = await Promise.all(queueIds.map(async (q) => {
      const [depth, completedTodayQ, failedTodayQ, avgExec] = await Promise.all([
        db.job.count({ where: { queueId: q.id, status: 'QUEUED' } }),
        db.job.count({ where: { queueId: q.id, status: 'COMPLETED', completedAt: { gte: midnight } } }),
        db.job.count({ where: { queueId: q.id, status: 'FAILED', completedAt: { gte: midnight } } }),
        db.jobExecution.aggregate({
          where: { job: { queueId: q.id }, status: 'COMPLETED', completedAt: { gte: midnight }, durationMs: { not: null } },
          _avg: { durationMs: true },
        }),
      ]);
      const totalQ = completedTodayQ + failedTodayQ;
      return {
        name: q.name,
        depth,
        workersOnline: workersOnlineNow,
        errorRate: totalQ > 0 ? (failedTodayQ / totalQ) * 100 : 0,
        avgExecutionMs: Math.round(avgExec._avg.durationMs || 0),
        jobsCompletedToday: completedTodayQ,
        jobsFailedToday: failedTodayQ,
      };
    }));

    const dlqByQueue = await Promise.all(queueIds.map(async (q) => {
      const count = await db.deadLetterQueue.count({
        where: { job: { queueId: q.id }, failedAt: { gte: midnight } },
      });
      return { queueName: q.name, count };
    }));

    const healthComponents: AIEnhancedRecommendationsInput['healthComponents'] = Object.entries(health).map(([key, val]) => ({
      component: key,
      status: String(val),
    }));

    const result = await generateEnhancedRecommendations({
      successRate,
      avgExecutionMs: Math.round(avgExecAgg._avg.durationMs || 0),
      peakQueueDepth: peakDepthAgg._max.peakQueueSize || 0,
      workerUptime: Math.round(workerUptime * 100) / 100,
      retryRate: Math.round(retryRate * 100) / 100,
      dlqEntries,
      workersOnline: workersOnlineNow,
      totalQueues: ids.length,
      slowestQueue: slowestQueueData?.name,
      busiestQueue: busiestQueue?.name,
      queues: queuesData,
      workers: allWorkers.map((w) => ({
        name: w.name,
        status: w.status,
        cpuUsage: w.cpuUsage,
        memoryUsage: w.memoryUsage,
        currentLoad: w.currentLoad,
        maxConcurrency: w.maxConcurrency,
      })),
      healthComponents,
      dlqByQueue,
    });

    return ok({ ...result, generatedAt: new Date().toISOString() });
  } catch (err) {
    return fail(err);
  }
}
