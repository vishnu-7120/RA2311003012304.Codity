/** PATCH /api/v1/dashboard/layouts/{id}  — update layout */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, noContent } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const body = await req.json();
    const existing = await db.dashboardLayout.findUnique({ where: { id } });
    if (!existing || existing.userId !== ctx.user.id) throw new NotFoundError('Layout', id);

    const updated = await db.dashboardLayout.update({
      where: { id },
      data: {
        ...(body.name && { name: body.name }),
        ...(body.configuration && { configuration: JSON.stringify(body.configuration) }),
        ...(body.isDefault !== undefined && { isDefault: body.isDefault }),
      },
    });
    if (body.isDefault) {
      await db.dashboardLayout.updateMany({
        where: { userId: ctx.user.id, NOT: { id } },
        data: { isDefault: false },
      });
    }
    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const existing = await db.dashboardLayout.findUnique({ where: { id } });
    if (!existing || existing.userId !== ctx.user.id) throw new NotFoundError('Layout', id);
    await db.dashboardLayout.delete({ where: { id } });
    return noContent();
  } catch (err) {
    return fail(err);
  }
}
