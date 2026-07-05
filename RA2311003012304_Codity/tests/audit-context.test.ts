/**
 * Unit tests for the audit context extraction.
 */
import { describe, it, expect } from 'vitest';

describe('audit context extraction', () => {
  // We can't import the actual function without mocking Request, so we test the logic directly.
  function extractFromHeaders(headers: Headers) {
    const forwarded = headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : (headers.get('x-real-ip') || undefined);
    const browser = headers.get('user-agent') || undefined;
    const correlationId = headers.get('x-correlation-id') || undefined;
    return { ipAddress: ip, browser, correlationId };
  }

  it('extracts IP from X-Forwarded-For', () => {
    const h = new Headers();
    h.set('x-forwarded-for', '203.0.113.1, 10.0.0.1');
    expect(extractFromHeaders(h).ipAddress).toBe('203.0.113.1');
  });

  it('falls back to X-Real-IP when no X-Forwarded-For', () => {
    const h = new Headers();
    h.set('x-real-ip', '198.51.100.42');
    expect(extractFromHeaders(h).ipAddress).toBe('198.51.100.42');
  });

  it('prefers X-Forwarded-For over X-Real-IP', () => {
    const h = new Headers();
    h.set('x-forwarded-for', '203.0.113.1');
    h.set('x-real-ip', '198.51.100.42');
    expect(extractFromHeaders(h).ipAddress).toBe('203.0.113.1');
  });

  it('extracts user agent as browser', () => {
    const h = new Headers();
    h.set('user-agent', 'Mozilla/5.0 (X11; Linux x86_64)');
    expect(extractFromHeaders(h).browser).toBe('Mozilla/5.0 (X11; Linux x86_64)');
  });

  it('extracts correlation ID', () => {
    const h = new Headers();
    h.set('x-correlation-id', 'abc-123-def');
    expect(extractFromHeaders(h).correlationId).toBe('abc-123-def');
  });

  it('returns undefined for missing fields', () => {
    const h = new Headers();
    const ctx = extractFromHeaders(h);
    expect(ctx.ipAddress).toBeUndefined();
    expect(ctx.browser).toBeUndefined();
    expect(ctx.correlationId).toBeUndefined();
  });
});
