import { metricsAuthorization } from './metrics-auth.ts';

export function adminEnabled(env: Readonly<Record<string, string | undefined>> = process.env) {
  const email = env.OPERATIONS_ADMIN_EMAIL?.trim().toLowerCase();
  return env.FEATURE_OPERATIONS_ADMIN_ENABLED === 'true' &&
    !!email && email.length <= 254 && /^[^\s@,*]+@[^\s@,*]+\.[^\s@,*]+$/.test(email) &&
    metricsAuthorization(null, env.OPERATIONS_ADMIN_BFF_SECRET) !== 'disabled';
}

export function adminEmailAllowed(email: string | null | undefined, env: Readonly<Record<string, string | undefined>> = process.env) {
  return adminEnabled(env) && typeof email === 'string' &&
    email.trim().toLowerCase() === env.OPERATIONS_ADMIN_EMAIL?.trim().toLowerCase();
}
