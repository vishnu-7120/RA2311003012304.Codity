/** GET /api/v1/workers/{id}/jobs — list active jobs for a worker */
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
    const worker = await db.worker.findUnique({ where: { id } });
    if (!worker) throw new NotFoundError('Worker', id);

    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get('page') || 1);
    const pageSize = Math.min(Number(sp.get('pageSize') || 50), 100);

    const where = { claimedBy: id, status: { in: ['CLAIMED', 'RUNNING'] } };
    const [items, total] = await Promise.all([
      db.job.findMany({ where, orderBy: { claimedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      db.job.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}
