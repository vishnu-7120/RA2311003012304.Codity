/**
 * POST /api/v1/auth/refresh
 * F-AUTH-03: Token refresh endpoint for seamless session continuation.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { validate, refreshSchema } from '@/lib/validation';
import { verifyRefreshToken, signAccessToken, signRefreshToken, generateOpaqueToken } from '@/lib/auth/jwt';
import { UnauthorizedError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = validate(refreshSchema, body);

    const payload = verifyRefreshToken(data.refreshToken);
    if (!payload) throw new UnauthorizedError('Invalid refresh token');

    const stored = await db.refreshToken.findUnique({ where: { token: payload.jti } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedError('Refresh token revoked or expired');
    }

    // Rotate: revoke old, issue new
    await db.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const user = await db.user.findUnique({ where: { id: stored.userId } });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedError('User not found or inactive');

    const membership = await db.organizationMember.findFirst({
      where: { userId: user.id },
      orderBy: { joinedAt: 'asc' },
    });

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      orgId: membership?.organizationId,
      role: (membership?.role as 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER') || 'MEMBER',
    });
    const newRefreshToken = generateOpaqueToken();
    const refreshJwt = signRefreshToken({ sub: user.id, jti: newRefreshToken });

    await db.refreshToken.create({
      data: {
        userId: user.id,
        token: newRefreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: req.headers.get('x-forwarded-for') || null,
        browser: req.headers.get('user-agent') || null,
      },
    });

    const auditCtx = extractAuditContext(req, user.id, membership?.organizationId);
    await recordAudit({
      ...auditCtx,
      action: 'TOKEN_REFRESHED',
      resourceType: 'User',
      resourceId: user.id,
    });

    return ok({
      accessToken,
      refreshToken: refreshJwt,
      expiresIn: 15 * 60,
    });
  } catch (err) {
    return fail(err);
  }
}
