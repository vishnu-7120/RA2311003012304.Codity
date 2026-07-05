/**
 * GET  /api/v1/dashboard/layouts   — list user layouts
 * POST /api/v1/dashboard/layouts   — save a layout
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, dashboardLayoutSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req);
    const layouts = await db.dashboardLayout.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: 'desc' },
    });
    return ok(layouts);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req);
    const body = await req.json();
    const data = validate(dashboardLayoutSchema, body);
    const layout = await db.dashboardLayout.create({
      data: {
        userId: ctx.user.id,
        name: data.name,
        configuration: JSON.stringify(data.configuration),
        isDefault: data.isDefault,
      },
    });
    if (data.isDefault) {
      // Unset other defaults
      await db.dashboardLayout.updateMany({
        where: { userId: ctx.user.id, NOT: { id: layout.id } },
        data: { isDefault: false },
      });
    }
    return created(layout);
  } catch (err) {
    return fail(err);
  }
}
