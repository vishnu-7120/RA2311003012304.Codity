/** GET /api/v1/audit/export — export audit logs as CSV or JSON */
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { authenticate, authorize } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'audit', 'read');

    const sp = req.nextUrl.searchParams;
    const format = (sp.get('format') || 'csv').toLowerCase();
    const startDate = sp.get('startDate');
    const endDate = sp.get('endDate');
    const action = sp.get('action');
    const resourceType = sp.get('resourceType');

    const where = {
      organizationId: ctx.user.organizationId,
      ...(action ? { action } : {}),
      ...(resourceType ? { resourceType } : {}),
      ...(startDate || endDate ? {
        createdAt: {
          ...(startDate ? { gte: new Date(startDate) } : {}),
          ...(endDate ? { lte: new Date(endDate) } : {}),
        },
      } : {}),
    };

    const items = await db.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 10000, // cap for export
      include: { actor: { select: { email: true } } },
    });

    if (format === 'json') {
      return NextResponse.json(
        items.map((i) => ({
          ...i,
          details: JSON.parse(i.details as string),
          actorEmail: i.actor?.email,
        })),
        { headers: { 'Content-Disposition': `attachment; filename="audit-logs-${Date.now()}.json"` } },
      );
    }

    // CSV
    const headers = ['id', 'createdAt', 'actorEmail', 'action', 'resourceType', 'resourceId', 'ipAddress', 'browser', 'correlationId', 'details'];
    const rows = items.map((i) => [
      i.id.toString(),
      i.createdAt.toISOString(),
      i.actor?.email || '',
      i.action,
      i.resourceType,
      i.resourceId || '',
      i.ipAddress || '',
      i.browser || '',
      i.correlationId || '',
      i.details,
    ].map(escapeCsv).join(','));
    const csv = [headers.join(','), ...rows].join('\n');

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="audit-logs-${Date.now()}.csv"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: { message: err instanceof Error ? err.message : 'Export failed' } },
      { status: 500 },
    );
  }
}
