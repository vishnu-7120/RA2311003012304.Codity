/**
 * GET /api/v1/audit/logs  — query audit logs with filters
 * GET /api/v1/audit/export — export as CSV/JSON
 */
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'audit', 'read');

    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get('page') || 1);
    const pageSize = Math.min(Number(sp.get('pageSize') || 50), 200);
    const actorId = sp.get('actorId');
    const action = sp.get('action');
    const resourceType = sp.get('resourceType');
    const resourceId = sp.get('resourceId');
    const correlationId = sp.get('correlationId');
    const startDate = sp.get('startDate');
    const endDate = sp.get('endDate');
    const search = sp.get('search');

    const where = {
      organizationId: ctx.user.organizationId,
      ...(actorId ? { actorId } : {}),
      ...(action ? { action } : {}),
      ...(resourceType ? { resourceType } : {}),
      ...(resourceId ? { resourceId } : {}),
      ...(correlationId ? { correlationId } : {}),
      ...(startDate || endDate ? {
        createdAt: {
          ...(startDate ? { gte: new Date(startDate) } : {}),
          ...(endDate ? { lte: new Date(endDate) } : {}),
        },
      } : {}),
      ...(search ? {
        OR: [
          { action: { contains: search } },
          { resourceType: { contains: search } },
          { ipAddress: { contains: search } },
          { browser: { contains: search } },
          { details: { contains: search } },
        ],
      } : {}),
    };

    const [items, total] = await Promise.all([
      db.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: { select: { id: true, email: true, firstName: true, lastName: true } },
        },
      }),
      db.auditLog.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}
