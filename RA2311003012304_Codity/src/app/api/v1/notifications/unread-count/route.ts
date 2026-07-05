/** GET /api/v1/notifications/unread-count */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const count = await db.notification.count({
      where: { organizationId: ctx.user.organizationId, status: 'UNREAD' },
    });
    return ok({ count });
  } catch (err) {
    return fail(err);
  }
}
