import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

// Minimal signed tokens: "<payload>.<hmac>". Payload is base64url JSON.
function sign(data: string): string {
  return createHmac('sha256', config.secret).update(data).digest('base64url');
}

export function issue(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${sign(data)}`;
}

export function verify<T>(token: unknown): T | null {
  if (typeof token !== 'string') return null;
  const [data, mac] = token.split('.');
  if (!data || !mac) return null;
  const expected = Buffer.from(sign(data));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString()) as T;
  } catch {
    return null;
  }
}

export function newVoterToken(): string {
  return issue({ v: randomUUID() });
}

export function safeEqual(a: string, b: string): boolean {
  const ha = createHmac('sha256', config.secret).update(a).digest();
  const hb = createHmac('sha256', config.secret).update(b).digest();
  return timingSafeEqual(ha, hb);
}
