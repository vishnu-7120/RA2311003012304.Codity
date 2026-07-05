/**
 * POST /api/v1/auth/reset-password
 * F-AUTH-04: Password reset with secure token-based flow and expiration.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { validate, resetPasswordSchema } from '@/lib/validation';
import { hashPassword } from '@/lib/auth/crypto';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

const RESET_SECRET = process.env.PWD_RESET_SECRET || 'flowforge-dev-reset-secret';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = validate(resetPasswordSchema, body);

    let payload: { sub: string; email: string; type: string };
    try {
      payload = jwt.verify(data.token, RESET_SECRET, {
        issuer: 'flowforge.io',
        audience: 'flowforge-reset',
      }) as typeof payload;
    } catch {
      throw new UnauthorizedError('Invalid or expired reset token');
    }
    if (payload.type !== 'pwd_reset') throw new UnauthorizedError('Invalid reset token');

    const passwordHash = await hashPassword(data.password);
    await db.user.update({
      where: { id: payload.sub },
      data: { passwordHash, updatedAt: new Date() },
    });

    // Revoke all refresh tokens (force re-login)
    await db.refreshToken.updateMany({
      where: { userId: payload.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const auditCtx = extractAuditContext(req, payload.sub);
    await recordAudit({
      ...auditCtx,
      action: 'PASSWORD_RESET',
      resourceType: 'User',
      resourceId: payload.sub,
    });

    return ok({ message: 'Password reset successful' });
  } catch (err) {
    return fail(err);
  }
}
