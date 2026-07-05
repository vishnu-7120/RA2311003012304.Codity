/**
 * Standardized API response helpers (Next.js Route Handlers).
 * All success responses follow { data, meta } shape; errors follow { error: { code, message, details } }.
 */
import { NextResponse } from 'next/server';
import { DomainError } from './errors';
import { logger } from './logger';
import { z } from 'zod';

export interface ApiMeta {
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  correlation_id?: string;
  [key: string]: unknown;
}

export interface ApiSuccess<T> {
  data: T;
  meta?: ApiMeta;
}

export function ok<T>(data: T, meta?: ApiMeta, status: number = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ data, meta }, { status });
}

export function created<T>(data: T, meta?: ApiMeta): NextResponse<ApiSuccess<T>> {
  return ok(data, meta, 201);
}

export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function paginate<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
  correlationId?: string,
): NextResponse<ApiSuccess<T[]>> {
  return ok(items, {
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    correlation_id: correlationId,
  });
}

export function fail(err: unknown, correlationId?: string): NextResponse {
  if (err instanceof DomainError) {
    if (err.status >= 500) {
      logger.error(err.message, { code: err.code, details: err.details, stack: err.stack }, 'unhandled_domain_error', correlationId);
    }
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details, correlation_id: correlationId } },
      { status: err.status },
    );
  }
  if (err instanceof z.ZodError) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details: err.issues, correlation_id: correlationId } },
      { status: 400 },
    );
  }
  // Unknown error
  logger.error('Unhandled error', { error: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : undefined }, 'unhandled_error', correlationId);
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: 'Internal server error', correlation_id: correlationId } },
    { status: 500 },
  );
}
