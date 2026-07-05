/**
 * PATCH  /api/v1/organizations/{id}/members/{memberId}  — change role
 * DELETE /api/v1/organizations/{id}/members/{memberId}  — remove member
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, noContent } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, updateMemberRoleSchema } from '@/lib/validation';
import { NotFoundError, ForbiddenError, ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

async function loadMembership(orgId: string, memberId: string) {
  const membership = await db.organizationMember.findUnique({
    where: { id: memberId },
    include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
  });
  if (!membership || membership.organizationId !== orgId) {
    throw new NotFoundError('Member', memberId);
  }
  return membership;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> },
) {
  try {
    const ctx = await authenticate(req);
    const { id, memberId } = await params;

    const requester = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: id, userId: ctx.user.id } },
    });
    if (!requester) throw new NotFoundError('Organization', id);
    if (requester.role !== 'OWNER' && requester.role !== 'ADMIN') {
      throw new ForbiddenError('Only owner or admin can change member roles');
    }

    const body = await req.json();
    const data = validate(updateMemberRoleSchema, body);
    const membership = await loadMembership(id, memberId);

    // Cannot demote the only owner
    if (membership.role === 'OWNER' && data.role !== 'OWNER') {
      const ownerCount = await db.organizationMember.count({
        where: { organizationId: id, role: 'OWNER' },
      });
      if (ownerCount <= 1) throw new ConflictError('Cannot demote the only owner');
    }

    const updated = await db.organizationMember.update({
      where: { id: memberId },
      data: { role: data.role },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, id),
      action: 'MEMBER_ROLE_CHANGED',
      resourceType: 'Organization',
      resourceId: id,
      details: { memberId, userId: membership.user.id, from: membership.role, to: data.role },
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> },
) {
  try {
    const ctx = await authenticate(req);
    const { id, memberId } = await params;

    const requester = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: id, userId: ctx.user.id } },
    });
    if (!requester) throw new NotFoundError('Organization', id);
    if (requester.role !== 'OWNER' && requester.role !== 'ADMIN' && requester.id !== memberId) {
      throw new ForbiddenError('Only owner, admin, or self can remove a member');
    }

    const membership = await loadMembership(id, memberId);
    if (membership.role === 'OWNER') {
      const ownerCount = await db.organizationMember.count({
        where: { organizationId: id, role: 'OWNER' },
      });
      if (ownerCount <= 1) throw new ConflictError('Cannot remove the only owner');
    }

    await db.organizationMember.delete({ where: { id: memberId } });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, id),
      action: 'MEMBER_REMOVED',
      resourceType: 'Organization',
      resourceId: id,
      details: { memberId, userId: membership.user.id, email: membership.user.email },
    });

    return noContent();
  } catch (err) {
    return fail(err);
  }
}
