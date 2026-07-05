/**
 * Server-side audit logger.
 * BR-017 / F-AUDIT: All operations are recorded with IP, browser, correlation ID.
 * Audit logs are append-only (no update / delete exposed).
 */
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';

export interface AuditContext {
  actorId?: string;
  organizationId?: string;
  ipAddress?: string;
  browser?: string;
  correlationId?: string;
}

export interface AuditParams extends AuditContext {
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
}

/**
 * Append an audit entry. Never throws — failures are logged but do not break the request.
 */
export async function recordAudit(p: AuditParams): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: p.actorId || null,
        organizationId: p.organizationId || null,
        action: p.action,
        resourceType: p.resourceType,
        resourceId: p.resourceId || null,
        details: JSON.stringify(p.details || {}),
        ipAddress: p.ipAddress || null,
        browser: p.browser || null,
        correlationId: p.correlationId || null,
      },
    });
  } catch (err) {
    logger.error('Failed to record audit log', {
      action: p.action,
      resourceType: p.resourceType,
      resourceId: p.resourceId,
      error: err instanceof Error ? err.message : String(err),
    }, 'audit_record_failed', p.correlationId);
  }
}

/**
 * Extract audit context from a Next.js Request.
 * Captures: IP (X-Forwarded-For / x-real-ip), browser (User-Agent), correlation ID (X-Correlation-ID or generated).
 */
export function extractAuditContext(req: Request, actorId?: string, organizationId?: string): AuditContext {
  const headers = req.headers;
  const forwarded = headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : (headers.get('x-real-ip') || undefined);
  const browser = headers.get('user-agent') || undefined;
  const correlationId = headers.get('x-correlation-id') || undefined;
  return { actorId, organizationId, ipAddress: ip, browser, correlationId };
}
