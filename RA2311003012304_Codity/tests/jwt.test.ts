/**
 * Unit tests for the JWT token provider.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  generateOpaqueToken,
  generateCorrelationId,
} from '@/lib/auth/jwt';

describe('JWT token provider', () => {
  describe('access token', () => {
    it('signs and verifies a valid access token', () => {
      const token = signAccessToken({ sub: 'user-123', email: 'test@example.com', orgId: 'org-1', role: 'OWNER' });
      const payload = verifyAccessToken(token);
      expect(payload).not.toBeNull();
      expect(payload?.sub).toBe('user-123');
      expect(payload?.email).toBe('test@example.com');
      expect(payload?.orgId).toBe('org-1');
      expect(payload?.role).toBe('OWNER');
      expect(payload?.type).toBe('access');
    });

    it('returns null for invalid token', () => {
      const payload = verifyAccessToken('invalid.token.here');
      expect(payload).toBeNull();
    });

    it('returns null for tampered token', () => {
      const token = signAccessToken({ sub: 'user-123', email: 'test@example.com' });
      const tampered = token.slice(0, -5) + 'XXXXX';
      const payload = verifyAccessToken(tampered);
      expect(payload).toBeNull();
    });

    it('rejects refresh token when verifying as access', () => {
      const refresh = signRefreshToken({ sub: 'user-123', jti: 'token-id' });
      const payload = verifyAccessToken(refresh);
      expect(payload).toBeNull();
    });
  });

  describe('refresh token', () => {
    it('signs and verifies a valid refresh token', () => {
      const token = signRefreshToken({ sub: 'user-123', jti: 'opaque-token-id' });
      const payload = verifyRefreshToken(token);
      expect(payload).not.toBeNull();
      expect(payload?.sub).toBe('user-123');
      expect(payload?.jti).toBe('opaque-token-id');
      expect(payload?.type).toBe('refresh');
    });

    it('returns null for invalid refresh token', () => {
      const payload = verifyRefreshToken('invalid');
      expect(payload).toBeNull();
    });

    it('rejects access token when verifying as refresh', () => {
      const access = signAccessToken({ sub: 'user-123', email: 'test@example.com' });
      const payload = verifyRefreshToken(access);
      expect(payload).toBeNull();
    });
  });

  describe('generateOpaqueToken', () => {
    it('generates a 64-char hex string', () => {
      const t = generateOpaqueToken();
      expect(t).toMatch(/^[a-f0-9]{64}$/);
    });

    it('generates unique tokens', () => {
      const t1 = generateOpaqueToken();
      const t2 = generateOpaqueToken();
      expect(t1).not.toBe(t2);
    });
  });

  describe('generateCorrelationId', () => {
    it('generates a non-empty string', () => {
      const id = generateCorrelationId();
      expect(id.length).toBeGreaterThan(10);
    });

    it('generates unique ids', () => {
      const ids = new Set<string>();
      for (let i = 0; i < 100; i++) {
        ids.add(generateCorrelationId());
      }
      expect(ids.size).toBe(100);
    });
  });
});
