/** GET /api/v1/queues/{id}/jobs — list jobs in a queue with filters & pagination */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, paginate } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const queue = await db.queue.findUnique({
      where: { id },
      include: { project: { include: { organization: { include: { members: { where: { userId: ctx.user.id } } } } } } },
    });
    if (!queue || queue.project.organization.members.length === 0) throw new NotFoundError('Queue', id);

    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get('page') || 1);
    const pageSize = Math.min(Number(sp.get('pageSize') || 50), 100);
    const status = sp.get('status');
    const type = sp.get('type');
    const sortBy = sp.get('sortBy') || 'createdAt';
    const sortOrder = (sp.get('sortOrder') || 'desc') as 'asc' | 'desc';

    const where: Record<string, unknown> = { queueId: id };
    if (status) where.status = status;
    if (type) where.type = type;

    const [items, total] = await Promise.all([
      db.job.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.job.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}
