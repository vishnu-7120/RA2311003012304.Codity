import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { analyzeJobFailure, type AIJobAnalysisInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const { jobId } = await req.json() as { jobId: string };

    if (!jobId) {
      return fail(new Error('jobId is required'));
    }

    const job = await db.job.findUnique({
      where: { id: jobId },
      include: {
        queue: { select: { name: true } },
        executions: {
          orderBy: { startedAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!job) {
      return fail(new Error('Job not found'));
    }

    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);

    const lastExecWithWorker = job.executions.find((e) => e.workerId);

    let workerInfo: AIJobAnalysisInput['worker'] = null;
    if (lastExecWithWorker?.workerId) {
      const w = await db.worker.findUnique({
        where: { id: lastExecWithWorker.workerId },
        select: { name: true, status: true, cpuUsage: true, memoryUsage: true, currentLoad: true },
      });
      if (w) {
        workerInfo = {
          name: w.name,
          status: w.status,
          cpuUsage: w.cpuUsage,
          memoryUsage: w.memoryUsage,
          currentLoad: w.currentLoad,
        };
      }
    }

    const dlqEntry = await db.deadLetterQueue.findFirst({
      where: { jobId: job.id },
      select: { errorMessage: true, stackTrace: true },
    });

    let queueMetrics: AIJobAnalysisInput['queueMetrics'] = null;
    if (job.queueId) {
      const [depth, completedToday, failedTodayQ, avgExec] = await Promise.all([
        db.job.count({ where: { queueId: job.queueId, status: 'QUEUED' } }),
        db.job.count({ where: { queueId: job.queueId, status: 'COMPLETED', completedAt: { gte: midnight } } }),
        db.job.count({ where: { queueId: job.queueId, status: 'FAILED', completedAt: { gte: midnight } } }),
        db.jobExecution.aggregate({
          where: { job: { queueId: job.queueId }, status: 'COMPLETED', completedAt: { gte: midnight }, durationMs: { not: null } },
          _avg: { durationMs: true },
        }),
      ]);
      const totalQ = completedToday + failedTodayQ;
      queueMetrics = {
        queueName: job.queue?.name || 'unknown',
        depth,
        jobsCompletedToday: completedToday,
        jobsFailedToday: failedTodayQ,
        avgExecutionMs: Math.round(avgExec._avg.durationMs || 0),
        errorRate: totalQ > 0 ? (failedTodayQ / totalQ) * 100 : 0,
      };
    }

    const input: AIJobAnalysisInput = {
      jobId: job.id,
      type: job.type,
      status: job.status,
      errorMessage: job.errorMessage,
      attemptCount: job.attemptCount,
      maxAttempts: job.maxAttempts,
      payload: (() => { try { return JSON.parse(typeof job.payload === 'string' ? job.payload : '{}'); } catch { return {}; } })(),
      createdAt: job.createdAt.toISOString(),
      queueName: job.queue?.name,
      executions: job.executions.map((e) => ({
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
      worker: workerInfo,
      dlqEntry: dlqEntry ? { errorMessage: dlqEntry.errorMessage, stackTrace: dlqEntry.stackTrace } : null,
      queueMetrics,
    };

    const analysis = await analyzeJobFailure(input);
    return ok({ analysis, jobId, generatedAt: new Date().toISOString() });
  } catch (err) {
    return fail(err);
  }
}
