import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const receiptTtlSeconds = 24 * 60 * 60;
const format = /^(\d{10})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

function attributionSecret() {
  const secret = process.env.REQUEST_GUARD_SECRET;
  return secret && Buffer.byteLength(secret) >= 32 && !/^PLACEHOLDER/i.test(secret) ? secret : undefined;
}

function signature(body: string, plate: string, browserSession: string, secret: string) {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['preview-attribution-v1', body, plate, browserSession]))
    .digest('base64url');
}

export function issuePreviewReceipt(plate: string, browserSession: string, now = Date.now()) {
  const secret = attributionSecret();
  if (!secret) return;
  const body = Math.floor(now / 1000) + '.' + randomBytes(16).toString('base64url');
  return body + '.' + signature(body, plate, browserSession, secret);
}

export function verifyPreviewReceipt(raw: string | null | undefined, plate: string, browserSession: string, now = Date.now()) {
  const secret = attributionSecret();
  if (!raw || !secret) return;
  const match = format.exec(raw);
  if (!match) return;
  const [, timestamp, nonce, claimed] = match;
  const receivedAt = Math.floor(now / 1000);
  const issuedAt = Number(timestamp);
  if (issuedAt > receivedAt + 30 || issuedAt <= receivedAt - receiptTtlSeconds) return;

  const calculated = signature(timestamp + '.' + nonce, plate, browserSession, secret);
  if (!timingSafeEqual(Buffer.from(claimed), Buffer.from(calculated))) return;
  return {
    hash: createHash('sha256').update(raw).digest('hex'),
    issuedDay: new Date(issuedAt * 1000).toISOString().slice(0, 10),
  };
}
