/**
 * GET  /api/v1/organizations/{id}/members  — list members
 * POST /api/v1/organizations/{id}/members  — invite member
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, inviteMemberSchema } from '@/lib/validation';
import { NotFoundError, ConflictError, ForbiddenError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const m = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: id, userId: ctx.user.id } },
    });
    if (!m) throw new NotFoundError('Organization', id);
    authorize(ctx, 'organization', 'read');

    const page = Number(req.nextUrl.searchParams.get('page') || 1);
    const pageSize = Math.min(Number(req.nextUrl.searchParams.get('pageSize') || 50), 100);

    const [items, total] = await Promise.all([
      db.organizationMember.findMany({
        where: { organizationId: id },
        include: { user: { select: { id: true, email: true, firstName: true, lastName: true, lastLoginAt: true } } },
        orderBy: { joinedAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.organizationMember.count({ where: { organizationId: id } }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const m = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: id, userId: ctx.user.id } },
    });
    if (!m) throw new NotFoundError('Organization', id);
    if (m.role !== 'OWNER' && m.role !== 'ADMIN') throw new ForbiddenError('Only owner or admin can invite members');

    const body = await req.json();
    const data = validate(inviteMemberSchema, body);

    const user = await db.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (!user) throw new NotFoundError('User', data.email);
    if (user.status !== 'ACTIVE') throw new ForbiddenError('User is not active');

    const existing = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: id, userId: user.id } },
    });
    if (existing) throw new ConflictError('User is already a member');

    const membership = await db.organizationMember.create({
      data: { organizationId: id, userId: user.id, role: data.role },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, id),
      action: 'MEMBER_INVITED',
      resourceType: 'Organization',
      resourceId: id,
      details: { invitedEmail: data.email, role: data.role, userId: user.id },
    });

    await broadcast({
      event: 'organization.member_added',
      data: { organizationId: id, userId: user.id, role: data.role, email: user.email },
      namespace: 'dashboard',
      room: `org:${id}`,
    });

    return created(membership);
  } catch (err) {
    return fail(err);
  }
}
