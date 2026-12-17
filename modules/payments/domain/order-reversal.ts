export function orderStatusAfterReversal(
  currentStatus: string,
  remaining: { count: number; full: number },
): 'refunded' | 'failed' | undefined {
  if (currentStatus === 'refunded') return undefined;
  if (remaining.count === 0) return 'refunded';
  if (remaining.full !== 1 || remaining.count > 1) return 'failed';
  // A separate, fully funded payment may remain. Never restore an order already in review.
  return undefined;
}
