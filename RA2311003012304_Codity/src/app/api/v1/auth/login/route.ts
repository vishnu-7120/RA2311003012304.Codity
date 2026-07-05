/**
 * POST /api/v1/auth/login
 * F-AUTH-02: Login with JWT access token (15-min expiry) and refresh token (7-day expiry).
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { validate, loginSchema } from '@/lib/validation';
import { verifyPassword } from '@/lib/auth/crypto';
import { signAccessToken, signRefreshToken, generateOpaqueToken, generateCorrelationId } from '@/lib/auth/jwt';
import { UnauthorizedError, ForbiddenError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    rateLimit({ ip: req.headers.get('x-forwarded-for') || undefined, ipLimit: 20 });

    const body = await req.json();
    const data = validate(loginSchema, body);

    const user = await db.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (!user) throw new UnauthorizedError('Invalid credentials');

    const passwordOk = await verifyPassword(data.password, user.passwordHash);
    if (!passwordOk) {
      const auditCtx = extractAuditContext(req, undefined, undefined);
      await recordAudit({
        ...auditCtx,
        action: 'LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        details: { email: data.email, reason: 'invalid_password' },
      });
      throw new UnauthorizedError('Invalid credentials');
    }

    if (user.status !== 'ACTIVE') throw new ForbiddenError(`Account is ${user.status}`);

    // Load first organization (default active scope)
    const membership = await db.organizationMember.findFirst({
      where: { userId: user.id },
      orderBy: { joinedAt: 'asc' },
      include: { organization: true },
    });

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      orgId: membership?.organizationId,
      role: (membership?.role as 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER') || 'MEMBER',
    });
    const refreshToken = generateOpaqueToken();
    const refreshJwt = signRefreshToken({ sub: user.id, jti: refreshToken });

    await db.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: req.headers.get('x-forwarded-for') || null,
        browser: req.headers.get('user-agent') || null,
      },
    });

    await db.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        ipAddress: req.headers.get('x-forwarded-for') || null,
        browser: req.headers.get('user-agent') || null,
        correlationId: req.headers.get('x-correlation-id') || generateCorrelationId(),
      },
    });

    const auditCtx = extractAuditContext(req, user.id, membership?.organizationId);
    await recordAudit({
      ...auditCtx,
      action: 'LOGIN_SUCCESS',
      resourceType: 'User',
      resourceId: user.id,
      details: { email: user.email },
    });

    logger.info('User logged in', { userId: user.id, email: user.email, orgId: membership?.organizationId }, 'login_success', auditCtx.correlationId);

    return ok({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: (membership?.role as 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER') || 'MEMBER',
        organizationId: membership?.organizationId,
        organizationName: membership?.organization.name,
        organizationSlug: membership?.organization.slug,
      },
      accessToken,
      refreshToken: refreshJwt,
      expiresIn: 15 * 60,
    });
  } catch (err) {
    return fail(err);
  }
}
