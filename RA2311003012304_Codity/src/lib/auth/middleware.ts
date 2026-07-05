/**
 * Auth helpers for Next.js Route Handlers.
 * Extracts the bearer token, verifies it, loads user + active org membership.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { verifyAccessToken } from './jwt';
import { UnauthorizedError, ForbiddenError } from '@/lib/errors';
import { logger } from '@/lib/logger';

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
  organizationId?: string;
}

export interface RequestContext {
  user: AuthenticatedUser;
  correlationId: string;
  ipAddress?: string;
  browser?: string;
}

function extractBearer(req: NextRequest | Request): string | null {
  const auth = req.headers.get('authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

/**
 * Authenticate a request. Throws UnauthorizedError if invalid.
 * Optionally requires an active organization scope.
 */
export async function authenticate(req: NextRequest | Request, opts: { requireOrg?: boolean } = {}): Promise<RequestContext> {
  const token = extractBearer(req);
  if (!token) throw new UnauthorizedError('Missing bearer token');

  const payload = verifyAccessToken(token);
  if (!payload) throw new UnauthorizedError('Invalid or expired token');

  const user = await db.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, firstName: true, lastName: true, status: true },
  });
  if (!user) throw new UnauthorizedError('User not found');
  if (user.status !== 'ACTIVE') throw new UnauthorizedError('Account is not active');

  // Resolve active organization membership
  let role: AuthenticatedUser['role'] = 'MEMBER';
  let organizationId: string | undefined = payload.orgId;

  if (organizationId) {
    const membership = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId: user.id } },
      select: { role: true },
    });
    if (!membership) {
      // Token claims org but user is no longer a member
      throw new ForbiddenError('User is not a member of the active organization');
    }
    role = membership.role as AuthenticatedUser['role'];
  } else if (opts.requireOrg) {
    // Fall back to the first membership
    const first = await db.organizationMember.findFirst({
      where: { userId: user.id },
      orderBy: { joinedAt: 'asc' },
      select: { role: true, organizationId: true },
    });
    if (!first) throw new ForbiddenError('User does not belong to any organization');
    role = first.role as AuthenticatedUser['role'];
    organizationId = first.organizationId;
  }

  const correlationId = req.headers.get('x-correlation-id') || undefined;
  const forwarded = req.headers.get('x-forwarded-for');
  const ipAddress = forwarded ? forwarded.split(',')[0].trim() : (req.headers.get('x-real-ip') || undefined);
  const browser = req.headers.get('user-agent') || undefined;

  const authed: AuthenticatedUser = {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role,
    organizationId,
  };

  return { user: authed, correlationId: correlationId || '', ipAddress, browser };
}

/**
 * Public-route helper. Returns null on missing/invalid token (does not throw).
 */
export async function tryAuthenticate(req: NextRequest | Request): Promise<RequestContext | null> {
  try {
    return await authenticate(req);
  } catch {
    return null;
  }
}

/** RBAC permission check. */
export function requireRole(ctx: RequestContext, ...allowed: AuthenticatedUser['role'][]): void {
  if (!allowed.includes(ctx.user.role)) {
    logger.warn('RBAC denied', { userId: ctx.user.id, role: ctx.user.role, required: allowed }, 'rbac_denied', ctx.correlationId);
    throw new ForbiddenError(`Requires role: ${allowed.join(' or ')}`);
  }
}

/**
 * RBAC permission matrix per spec.
 * Owner: full everywhere. Admin: full org/project/queue/job/dashboard, read worker.
 * Member: read org/project/queue/worker/dashboard, create queue, full job.
 * Viewer: read everything.
 */
export type PermissionResource = 'organization' | 'project' | 'queue' | 'job' | 'worker' | 'dashboard' | 'audit' | 'notification' | 'schedule';
export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'execute' | 'manage';

const MATRIX: Record<AuthenticatedUser['role'], Partial<Record<PermissionResource, PermissionAction[]>>> = {
  OWNER:  { organization: ['create','read','update','delete','manage'], project: ['create','read','update','delete'], queue: ['create','read','update','delete','execute'], job: ['create','read','update','delete','execute'], worker: ['create','read','update','delete'], dashboard: ['create','read','update','delete'], audit: ['read','delete'], notification: ['read','update','delete'], schedule: ['create','read','update','delete'] },
  ADMIN:  { organization: ['read','update'], project: ['create','read','update','delete'], queue: ['create','read','update','delete','execute'], job: ['create','read','update','delete','execute'], worker: ['read'], dashboard: ['create','read','update','delete'], audit: ['read','delete'], notification: ['read','update','delete'], schedule: ['create','read','update','delete'] },
  MEMBER: { organization: ['read'], project: ['read'], queue: ['create','read','execute'], job: ['create','read','update','execute'], worker: ['read'], dashboard: ['read'], audit: ['read'], notification: ['read','update'], schedule: ['create','read','update'] },
  VIEWER: { organization: ['read'], project: ['read'], queue: ['read'], job: ['read'], worker: ['read'], dashboard: ['read'], audit: ['read'], notification: ['read'], schedule: ['read'] },
};

export function checkPermission(role: AuthenticatedUser['role'], resource: PermissionResource, action: PermissionAction): boolean {
  const allowed = MATRIX[role]?.[resource];
  if (!allowed) return false;
  return allowed.includes(action);
}

export function authorize(ctx: RequestContext, resource: PermissionResource, action: PermissionAction): void {
  if (!checkPermission(ctx.user.role, resource, action)) {
    throw new ForbiddenError(`Role ${ctx.user.role} cannot ${action} ${resource}`);
  }
}
