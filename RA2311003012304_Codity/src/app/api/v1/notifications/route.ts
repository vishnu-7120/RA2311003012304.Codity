/** GET /api/v1/notifications — list notifications */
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
    const severity = sp.get('severity');
    const status = sp.get('status');

    const where = {
      organizationId: ctx.user.organizationId,
      ...(severity ? { severity } : {}),
      ...(status ? { status } : {}),
    };
    const [items, total] = await Promise.all([
      db.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.notification.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}
