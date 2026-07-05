/**
 * GET  /api/v1/organizations  — list organizations for current user
 * POST /api/v1/organizations  — create organization
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, createOrganizationSchema } from '@/lib/validation';
import { ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req);
    const page = Number(req.nextUrl.searchParams.get('page') || 1);
    const pageSize = Math.min(Number(req.nextUrl.searchParams.get('pageSize') || 50), 100);

    const where = { userId: ctx.user.id };
    const [items, total] = await Promise.all([
      db.organizationMember.findMany({
        where,
        include: { organization: true },
        orderBy: { joinedAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.organizationMember.count({ where }),
    ]);

    return paginate(
      items.map((m) => ({
        ...m.organization,
        role: m.role,
        joinedAt: m.joinedAt,
      })),
      total,
      page,
      pageSize,
      ctx.correlationId,
    );
  } catch (err) {
    return fail(err, undefined);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req);
    authorize(ctx, 'organization', 'create');
    const body = await req.json();
    const data = validate(createOrganizationSchema, body);

    const slugExists = await db.organization.findUnique({ where: { slug: data.slug } });
    if (slugExists) throw new ConflictError('Slug already taken');

    const org = await db.organization.create({
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        ownerId: ctx.user.id,
        createdBy: ctx.user.id,
        updatedBy: ctx.user.id,
        ipAddress: ctx.ipAddress,
        correlationId: ctx.correlationId,
      },
    });
    await db.organizationMember.create({
      data: { organizationId: org.id, userId: ctx.user.id, role: 'OWNER' },
    });

    const auditCtx = extractAuditContext(req, ctx.user.id, org.id);
    await recordAudit({
      ...auditCtx,
      action: 'ORGANIZATION_CREATED',
      resourceType: 'Organization',
      resourceId: org.id,
      details: { name: org.name, slug: org.slug },
    });

    await broadcast({
      event: 'organization.created',
      data: { id: org.id, name: org.name, slug: org.slug },
      namespace: 'dashboard',
    });

    return ok(org, { correlation_id: ctx.correlationId }, 201);
  } catch (err) {
    return fail(err);
  }
}
