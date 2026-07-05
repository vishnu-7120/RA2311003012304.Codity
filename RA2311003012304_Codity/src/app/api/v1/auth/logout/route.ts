/**
 * POST /api/v1/auth/logout
 * F-AUTH-05: Session invalidation and logout with token blacklisting.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, noContent } from '@/lib/api';
import { validate, refreshSchema } from '@/lib/validation';
import { verifyRefreshToken } from '@/lib/auth/jwt';
import { authenticate } from '@/lib/auth/middleware';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    let ctx = null;
    try { ctx = await authenticate(req); } catch { /* allow logout even if access expired */ }
    const body = await req.json().catch(() => ({}));
    const data = validate(refreshSchema, body);

    const payload = verifyRefreshToken(data.refreshToken);
    if (payload) {
      const stored = await db.refreshToken.findUnique({ where: { token: payload.jti } });
      if (stored && !stored.revokedAt) {
        await db.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        });
      }
    }

    if (ctx) {
      const auditCtx = extractAuditContext(req, ctx.user.id, ctx.user.organizationId);
      await recordAudit({
        ...auditCtx,
        action: 'LOGOUT',
        resourceType: 'User',
        resourceId: ctx.user.id,
      });
    }

    return noContent();
  } catch (err) {
    return fail(err);
  }
}
