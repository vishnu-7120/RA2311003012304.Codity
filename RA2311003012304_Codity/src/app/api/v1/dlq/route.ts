/**
 * GET  /api/v1/dlq  — list DLQ entries
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, paginate } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get('page') || 1);
    const pageSize = Math.min(Number(sp.get('pageSize') || 50), 100);
    const status = sp.get('status');

    const where = {
      ...(status ? { status } : {}),
      job: { queue: { project: { organizationId: ctx.user.organizationId } } },
    };

    const [items, total] = await Promise.all([
      db.deadLetterQueue.findMany({
        where,
        include: { job: { select: { id: true, queueId: true, type: true, payload: true } } },
        orderBy: { failedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.deadLetterQueue.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}
