import { commerceMetrics } from '../../../../modules/observability/commerce-metrics';
import { metricsAuthorization, metricsDays } from '../../../../modules/observability/metrics-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function GET(request: Request) {
  const auth = metricsAuthorization(request.headers.get('authorization'), process.env.COMMERCE_METRICS_SECRET);
  if (auth === 'disabled') return Response.json({ code: 'DISABLED' }, { headers, status: 503 });
  if (auth !== 'allowed') return Response.json({ code: 'UNAUTHORIZED' }, { headers, status: 401 });

  const days = metricsDays(new URL(request.url).searchParams.get('days'));
  if (days === null) return Response.json({ code: 'INVALID_REQUEST' }, { headers, status: 400 });
  try {
    return Response.json(await commerceMetrics(days), { headers });
  } catch {
    return Response.json({ code: 'UNAVAILABLE' }, { headers, status: 503 });
  }
}
