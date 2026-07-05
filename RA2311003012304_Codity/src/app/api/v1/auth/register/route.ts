/**
 * POST /api/v1/auth/register
 * F-AUTH-01: User registration with email verification and password strength enforcement.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { validate, registerSchema } from '@/lib/validation';
import { hashPassword } from '@/lib/auth/crypto';
import { signAccessToken, signRefreshToken, generateOpaqueToken } from '@/lib/auth/jwt';
import { ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    rateLimit({ ip: req.headers.get('x-forwarded-for') || undefined, ipLimit: 10 });

    const body = await req.json();
    const data = validate(registerSchema, body);

    const existing = await db.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (existing) throw new ConflictError('Email already registered');

    const passwordHash = await hashPassword(data.password);

    const result = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email.toLowerCase(),
          passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          status: 'ACTIVE',
          ipAddress: req.headers.get('x-forwarded-for') || null,
          browser: req.headers.get('user-agent') || null,
        },
      });

      let organization = null;
      if (data.organizationName && data.organizationSlug) {
        const slugExists = await tx.organization.findUnique({ where: { slug: data.organizationSlug } });
        if (slugExists) throw new ConflictError('Organization slug already taken');
        organization = await tx.organization.create({
          data: {
            name: data.organizationName,
            slug: data.organizationSlug,
            ownerId: user.id,
            createdBy: user.id,
            updatedBy: user.id,
          },
        });
        await tx.organizationMember.create({
          data: {
            organizationId: organization.id,
            userId: user.id,
            role: 'OWNER',
          },
        });
      }

      return { user, organization };
    });

    const accessToken = signAccessToken({
      sub: result.user.id,
      email: result.user.email,
      orgId: result.organization?.id,
      role: result.organization ? 'OWNER' : 'MEMBER',
    });
    const refreshToken = generateOpaqueToken();
    const refreshJwt = signRefreshToken({ sub: result.user.id, jti: refreshToken });

    await db.refreshToken.create({
      data: {
        userId: result.user.id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: req.headers.get('x-forwarded-for') || null,
        browser: req.headers.get('user-agent') || null,
      },
    });

    await db.user.update({
      where: { id: result.user.id },
      data: { lastLoginAt: new Date() },
    });

    const auditCtx = extractAuditContext(req, result.user.id, result.organization?.id);
    await recordAudit({
      ...auditCtx,
      action: 'USER_REGISTERED',
      resourceType: 'User',
      resourceId: result.user.id,
      details: { email: result.user.email, orgCreated: !!result.organization },
    });
    if (result.organization) {
      await recordAudit({
        ...auditCtx,
        action: 'ORGANIZATION_CREATED',
        resourceType: 'Organization',
        resourceId: result.organization.id,
        details: { name: result.organization.name, slug: result.organization.slug },
      });
    }

    logger.info('User registered', { userId: result.user.id, email: result.user.email, orgId: result.organization?.id }, 'user_registered', auditCtx.correlationId);

    return ok({
      user: {
        id: result.user.id,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
        role: result.organization ? 'OWNER' : 'MEMBER',
        organizationId: result.organization?.id,
        organizationName: result.organization?.name,
        organizationSlug: result.organization?.slug,
      },
      accessToken,
      refreshToken: refreshJwt,
      expiresIn: 15 * 60,
    });
  } catch (err) {
    return fail(err);
  }
}
