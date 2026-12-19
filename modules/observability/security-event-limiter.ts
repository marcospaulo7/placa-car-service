// Limits telemetry amplification, not the underlying security controls.
// Fixed event vocabulary and bounded rolling queues: memory cannot grow with attacker input.
const securityEvents = [
  'turnstile_validation_failed', 'rate_limit_exceeded', 'provider_circuit_breaker_opened',
  'otp_validation_failed', 'authorization_denied',
] as const;

export function createSecurityEventLimiter(now: () => number = () => performance.now()) {
  const admitted = new Map<string, number[]>(securityEvents.map(event => [event, []]));
  return (event: string): boolean => {
    const arrivals = admitted.get(event);
    if (!arrivals) return true; // Commerce and financial telemetry retain their original semantics.
    const timestamp = now();
    while (arrivals.length && arrivals[0] <= timestamp - 60_000) arrivals.shift();
    if (arrivals.length >= 5) return false;
    arrivals.push(timestamp);
    return true;
  };
}
