/**
 * GET  /api/v1/schedules  — list schedules
 * POST /api/v1/schedules  — create schedule
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, createScheduleSchema } from '@/lib/validation';
import { NotFoundError } from '@/lib/errors';
import { createSchedule } from '@/lib/scheduler/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'schedule', 'read');

    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get('page') || 1);
    const pageSize = Math.min(Number(sp.get('pageSize') || 50), 100);
    const queueId = sp.get('queueId');

    const where = {
      ...(queueId ? { queueId } : {}),
      queue: { project: { organizationId: ctx.user.organizationId } },
    };
    const [items, total] = await Promise.all([
      db.scheduledJob.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      db.scheduledJob.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'schedule', 'create');

    const body = await req.json();
    const data = validate(createScheduleSchema, body);

    const queue = await db.queue.findUnique({
      where: { id: data.queueId },
      include: { project: { select: { organizationId: true } } },
    });
    if (!queue) throw new NotFoundError('Queue', data.queueId);
    if (queue.project.organizationId !== ctx.user.organizationId) {
      throw new NotFoundError('Queue', data.queueId);
    }

    const schedule = await createSchedule({
      queueId: data.queueId,
      name: data.name,
      cronExpression: data.cronExpression,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
      intervalMs: data.intervalMs,
      payload: data.payload,
      timezone: data.timezone,
      actorId: ctx.user.id,
      organizationId: ctx.user.organizationId!,
    });

    return created(schedule);
  } catch (err) {
    return fail(err);
  }
}
