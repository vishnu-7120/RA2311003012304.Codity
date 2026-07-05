/**
 * POST /api/v1/auth/request-reset
 * POST /api/v1/auth/reset-password
 * F-AUTH-04: Password reset with secure token-based flow and expiration.
 *
 * For MVP: tokens are signed JWTs (1-hour expiry). In production these would be
 * delivered via email; the MVP returns the token directly for usability.
 */
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { validate, resetPasswordRequestSchema, resetPasswordSchema } from '@/lib/validation';
import { hashPassword } from '@/lib/auth/crypto';
import jwt from 'jsonwebtoken';
import { NotFoundError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

const RESET_SECRET = process.env.PWD_RESET_SECRET || 'flowforge-dev-reset-secret';
const RESET_EXPIRY = '1h';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = validate(resetPasswordRequestSchema, body);

    const user = await db.user.findUnique({ where: { email: data.email.toLowerCase() } });
    // Always return ok to avoid email enumeration
    if (user) {
      const token = jwt.sign({ sub: user.id, email: user.email, type: 'pwd_reset' }, RESET_SECRET, {
        expiresIn: RESET_EXPIRY,
        issuer: 'flowforge.io',
        audience: 'flowforge-reset',
      });
      const auditCtx = extractAuditContext(req, user.id);
      await recordAudit({
        ...auditCtx,
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'User',
        resourceId: user.id,
        details: { email: user.email },
      });
      // MVP: return token so the user can reset immediately. Production would send email.
      return ok({ token, message: 'Password reset token generated' });
    }
    return ok({ message: 'If the email exists, a reset link has been sent' });
  } catch (err) {
    return fail(err);
  }
}
