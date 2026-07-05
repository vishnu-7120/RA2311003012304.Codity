'use client';

/** Generate a short correlation id for client-side request tracing. */
export function generateCorrelationId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
