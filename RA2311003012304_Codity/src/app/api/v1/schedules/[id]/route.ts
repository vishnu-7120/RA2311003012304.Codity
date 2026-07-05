/** GET /api/v1/schedules/{id} — get schedule */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const schedule = await db.scheduledJob.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!schedule) throw new NotFoundError('Schedule', id);
    if (schedule.queue.project.organizationId !== ctx.user.organizationId) throw new NotFoundError('Schedule', id);
    return ok(schedule);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const schedule = await db.scheduledJob.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!schedule) throw new NotFoundError('Schedule', id);
    if (schedule.queue.project.organizationId !== ctx.user.organizationId) throw new NotFoundError('Schedule', id);
    await db.scheduledJob.delete({ where: { id } });
    return ok({ deleted: true });
  } catch (err) {
    return fail(err);
  }
}
