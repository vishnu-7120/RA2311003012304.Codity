/** PATCH /api/v1/notifications/{id}/acknowledge — acknowledge a notification */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    const n = await db.notification.findUnique({ where: { id } });
    if (!n || n.organizationId !== ctx.user.organizationId) throw new NotFoundError('Notification', id);

    const updated = await db.notification.update({
      where: { id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: new Date(),
        acknowledgedBy: ctx.user.id,
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'NOTIFICATION_ACKNOWLEDGED',
      resourceType: 'Notification',
      resourceId: id,
      details: { note: body?.note },
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
