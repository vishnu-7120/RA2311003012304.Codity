/**
 * Hashing utilities — BCrypt for passwords (cost 12, per NFR-SEC02),
 * SHA-256 for API key fingerprints.
 */
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashApiKey(plain: string): string {
  return crypto.createHash('sha256').update(plain).digest('hex');
}

export function generateApiKey(): string {
  return `ffk_${crypto.randomBytes(24).toString('hex')}`;
}

/** AES-256-GCM encryption for sensitive data at rest (NFR-SEC: AES-256-GCM). */
const ENC_KEY = process.env.AES_ENC_KEY || crypto.randomBytes(32).toString('hex').slice(0, 64);
const KEY_BUF = Buffer.from(ENC_KEY.padEnd(64, '0').slice(0, 64), 'hex');

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY_BUF, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decrypt(payload: string): string {
  const [ivHex, tagHex, encHex] = payload.split(':');
  if (!ivHex || !tagHex || !encHex) throw new Error('Invalid encrypted payload');
  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY_BUF, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const dec = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return dec.toString('utf8');
}
