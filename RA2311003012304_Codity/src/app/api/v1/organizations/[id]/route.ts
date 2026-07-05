/**
 * GET    /api/v1/organizations/{id}        — get organization
 * PATCH  /api/v1/organizations/{id}        — update organization
 * DELETE /api/v1/organizations/{id}        — archive organization (soft delete)
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, noContent } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { NotFoundError, ForbiddenError, ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

async function getOrgForUser(orgId: string, userId: string) {
  const m = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId } },
    include: { organization: true },
  });
  if (!m) throw new NotFoundError('Organization', orgId);
  return m;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const m = await getOrgForUser(id, ctx.user.id);
    authorize(ctx, 'organization', 'read');
    return ok({ ...m.organization, role: m.role });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const m = await getOrgForUser(id, ctx.user.id);
    authorize(ctx, 'organization', 'update');
    const body = await req.json();
    const { name, description, settings, status } = body;
    if (name !== undefined && (typeof name !== 'string' || name.length < 2)) {
      throw new Error('Invalid name');
    }
    const updated = await db.organization.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(settings && { settings: JSON.stringify(settings) }),
        ...(status && { status }),
        updatedBy: ctx.user.id,
      },
    });
    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, id),
      action: 'ORGANIZATION_UPDATED',
      resourceType: 'Organization',
      resourceId: id,
      details: body,
    });
    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const m = await getOrgForUser(id, ctx.user.id);
    if (m.role !== 'OWNER') throw new ForbiddenError('Only owner can delete the organization');
    // Soft archive
    const updated = await db.organization.update({
      where: { id },
      data: { status: 'ARCHIVED', updatedBy: ctx.user.id },
    });
    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, id),
      action: 'ORGANIZATION_ARCHIVED',
      resourceType: 'Organization',
      resourceId: id,
    });
    return noContent();
  } catch (err) {
    return fail(err);
  }
}
