/**
 * GET  /api/v1/projects   — list projects (optionally filtered by organizationId)
 * POST /api/v1/projects   — create project
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, createProjectSchema } from '@/lib/validation';
import { NotFoundError, ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'project', 'read');

    const orgId = req.nextUrl.searchParams.get('organizationId') || ctx.user.organizationId!;
    // Verify membership
    const m = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: ctx.user.id } },
    });
    if (!m) throw new NotFoundError('Organization', orgId);

    const page = Number(req.nextUrl.searchParams.get('page') || 1);
    const pageSize = Math.min(Number(req.nextUrl.searchParams.get('pageSize') || 50), 100);

    const where = { organizationId: orgId, status: { not: 'ARCHIVED' } };
    const [items, total] = await Promise.all([
      db.project.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.project.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'project', 'create');

    const body = await req.json();
    const data = validate(createProjectSchema, body);
    const orgId = ctx.user.organizationId!;

    const member = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: ctx.user.id } },
    });
    if (!member) throw new NotFoundError('Organization', orgId);

    const slugExists = await db.project.findFirst({
      where: { organizationId: orgId, slug: data.slug },
    });
    if (slugExists) throw new ConflictError('Project slug already exists in organization');

    const project = await db.project.create({
      data: {
        organizationId: orgId,
        name: data.name,
        slug: data.slug,
        description: data.description,
        configuration: JSON.stringify(data.configuration || {}),
        createdBy: ctx.user.id,
        updatedBy: ctx.user.id,
        ipAddress: ctx.ipAddress,
        browser: ctx.browser,
        correlationId: ctx.correlationId,
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, orgId),
      action: 'PROJECT_CREATED',
      resourceType: 'Project',
      resourceId: project.id,
      details: { name: project.name, slug: project.slug },
    });

    await broadcast({
      event: 'project.created',
      data: { id: project.id, name: project.name, organizationId: orgId },
      namespace: 'dashboard',
      room: `org:${orgId}`,
    });

    return created(project);
  } catch (err) {
    return fail(err);
  }
}
