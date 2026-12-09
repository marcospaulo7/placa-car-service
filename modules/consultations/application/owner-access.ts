import { timingSafeEqual } from 'node:crypto';

const tokenFormat = /^[a-f0-9]{64}$/;

export function hasOwnerLookupAccess(authorization: string | null, token = process.env.OWNER_LOOKUP_TOKEN) {
  if (!token || !tokenFormat.test(token) || !authorization?.startsWith('Bearer ')) return false;
  const supplied = authorization.slice('Bearer '.length);
  return tokenFormat.test(supplied) && timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(token, 'hex'));
}
