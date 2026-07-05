/**
 * FlowForge JWT Token Provider
 * Issues, validates, and rotates JWT access tokens (15m) and refresh tokens (7d).
 */
import jwt, { SignOptions, VerifyOptions } from 'jsonwebtoken';
import crypto from 'crypto';

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'flowforge-dev-access-secret-change-in-prod';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'flowforge-dev-refresh-secret-change-in-prod';
const ISSUER = 'flowforge.io';
const AUDIENCE = 'flowforge-api';
export const ACCESS_EXPIRY = '15m';
export const REFRESH_EXPIRY_DAYS = 7;

export interface AccessTokenPayload {
  sub: string;
  email: string;
  orgId?: string;
  role?: string;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  const opts: SignOptions = {
    expiresIn: ACCESS_EXPIRY,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: 'HS256',
  };
  return jwt.sign({ ...payload, type: 'access' }, ACCESS_SECRET, opts);
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, 'type'>): string {
  const opts: SignOptions = {
    expiresIn: `${REFRESH_EXPIRY_DAYS}d`,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: 'HS256',
  };
  return jwt.sign({ ...payload, type: 'refresh' }, REFRESH_SECRET, opts);
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const opts: VerifyOptions = { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] };
    const decoded = jwt.verify(token, ACCESS_SECRET, opts) as AccessTokenPayload;
    if (decoded.type !== 'access') return null;
    return decoded;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
  try {
    const opts: VerifyOptions = { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] };
    const decoded = jwt.verify(token, REFRESH_SECRET, opts) as RefreshTokenPayload;
    if (decoded.type !== 'refresh') return null;
    return decoded;
  } catch {
    return null;
  }
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateCorrelationId(): string {
  return `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
}
