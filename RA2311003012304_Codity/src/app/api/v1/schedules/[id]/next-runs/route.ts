/** GET /api/v1/schedules/{id}/next-runs — preview next N run times */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';
import { nextRuns } from '@/lib/scheduler/cron';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const count = Math.min(Number(req.nextUrl.searchParams.get('count') || 5), 50);

    const sched = await db.scheduledJob.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!sched) throw new NotFoundError('Schedule', id);
    if (sched.queue.project.organizationId !== ctx.user.organizationId) throw new NotFoundError('Schedule', id);

    if (!sched.cronExpression) {
      return ok({ runs: sched.nextRunAt ? [sched.nextRunAt] : [] });
    }
    const runs = nextRuns(sched.cronExpression, new Date(), count, sched.timezone);
    return ok({ runs });
  } catch (err) {
    return fail(err);
  }
}
