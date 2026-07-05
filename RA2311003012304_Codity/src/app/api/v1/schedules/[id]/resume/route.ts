/** POST /api/v1/schedules/{id}/resume */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';
import { resumeSchedule } from '@/lib/scheduler/service';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const sched = await db.scheduledJob.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!sched) throw new NotFoundError('Schedule', id);
    if (sched.queue.project.organizationId !== ctx.user.organizationId) throw new NotFoundError('Schedule', id);
    const updated = await resumeSchedule(id);
    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
