/**
 * GET    /api/v1/projects/{id}  — get project
 * PATCH  /api/v1/projects/{id}  — update project
 * DELETE /api/v1/projects/{id}  — archive project
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, noContent } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, updateProjectSchema } from '@/lib/validation';
import { NotFoundError, ForbiddenError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

async function loadProjectForUser(projectId: string, userId: string, orgId?: string) {
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project) throw new NotFoundError('Project', projectId);
  const membership = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: project.organizationId, userId } },
  });
  if (!membership) throw new NotFoundError('Project', projectId);
  return { project, membership };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const { project } = await loadProjectForUser(id, ctx.user.id);
    authorize(ctx, 'project', 'read');
    return ok(project);
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const { project, membership } = await loadProjectForUser(id, ctx.user.id);
    if (membership.role === 'VIEWER') throw new ForbiddenError('Viewers cannot update projects');
    authorize(ctx, 'project', 'update');

    const body = await req.json();
    const data = validate(updateProjectSchema, body);

    if (data.slug && data.slug !== project.slug) {
      const slugExists = await db.project.findFirst({
        where: { organizationId: project.organizationId, slug: data.slug, NOT: { id: project.id } },
      });
      if (slugExists) throw new Error('Slug already exists in organization');
    }

    const updated = await db.project.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.slug && { slug: data.slug }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.configuration && { configuration: JSON.stringify(data.configuration) }),
        updatedBy: ctx.user.id,
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, project.organizationId),
      action: 'PROJECT_UPDATED',
      resourceType: 'Project',
      resourceId: id,
      details: data,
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
    const { project, membership } = await loadProjectForUser(id, ctx.user.id);
    if (membership.role === 'VIEWER' || membership.role === 'MEMBER') {
      throw new ForbiddenError('Only admins and owners can delete projects');
    }
    authorize(ctx, 'project', 'delete');

    const archived = await db.project.update({
      where: { id },
      data: { status: 'ARCHIVED', updatedBy: ctx.user.id },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, project.organizationId),
      action: 'PROJECT_ARCHIVED',
      resourceType: 'Project',
      resourceId: id,
    });

    return noContent();
  } catch (err) {
    return fail(err);
  }
}
