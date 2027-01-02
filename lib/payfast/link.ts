import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

// The link a learner sends a parent to pay with. It names the learner, expires, and is signed,
// so nobody can make one up for someone else or keep using an old one.
const DAYS = 14;

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(`pay:${body}`).digest('base64url');

export function makePayLink(learnerId: string, secret: string, now = Date.now()): string {
  const body = `${learnerId}.${now + DAYS * 86_400_000}`;
  return `${body}.${sign(body, secret)}`;
}

/** The learner the link is for, or null if it was altered or has expired. */
export function readPayLink(link: string, secret: string, now = Date.now()): string | null {
  const [learnerId, expires, signature, ...rest] = link.split('.');
  if (!signature || rest.length) return null;
  const expected = sign(`${learnerId}.${expires}`, secret);
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  return Number(expires) > now ? learnerId : null;
}
