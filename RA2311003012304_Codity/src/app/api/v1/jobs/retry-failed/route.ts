/** POST /api/v1/jobs/retry-failed — retry all failed jobs (optionally in a queue) */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const queueId = req.nextUrl.searchParams.get('queueId');

    const where = {
      status: 'FAILED' as const,
      ...(queueId ? { queueId } : {}),
      queue: { project: { organizationId: ctx.user.organizationId } },
    };

    const failedJobs = await db.job.findMany({ where, select: { id: true } });

    if (failedJobs.length === 0) {
      return ok({ retried: 0, message: 'No failed jobs to retry' });
    }

    const now = new Date();
    const result = await db.job.updateMany({
      where: { id: { in: failedJobs.map((j) => j.id) } },
      data: {
        status: 'QUEUED',
        scheduledAt: now,
        attemptCount: 0,
        errorMessage: null,
        version: { increment: 1 },
        updatedBy: ctx.user.id,
      },
    });

    await broadcast({
      event: 'jobs.bulk_retried',
      data: { count: result.count, organizationId: ctx.user.organizationId },
      namespace: 'jobs',
      room: `org:${ctx.user.organizationId}`,
    });

    return ok({ retried: result.count });
  } catch (err) {
    return fail(err);
  }
}
