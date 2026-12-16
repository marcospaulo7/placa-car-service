import { readSmallJson } from '../../../../../modules/shared/request-body';
import { z } from 'zod';
import { database } from '../../../../../modules/shared/db';
import { subjectDigest, allowRequest } from '../../../../../modules/shared/request-guards';

type OrderRow = {
  id: string;
  product_code: string;
  status: string;
  generation: string | null;
  delivery: string | null;
};

function progress(row: OrderRow) {
  if (row.status === 'refunded') return { payment: 'refunded', report: 'revoked', delivery: 'revoked' };
  if (row.status === 'failed') return { payment: 'review', report: 'revoked', delivery: 'revoked' };
  if (row.status === 'pending') return { payment: 'pending', report: 'waiting', delivery: 'waiting' };

  if (row.status === 'ready') {
    const delivery = row.delivery === 'done' ? 'sent'
      : row.delivery === 'processing' ? 'sending'
      : row.delivery === 'pending' ? 'queued'
      : row.delivery === 'review' ? 'review' : 'waiting';
    return { payment: 'confirmed', report: 'ready', delivery };
  }

  const report = row.generation === 'review' ? 'review'
    : row.generation === 'processing' || row.status === 'processing' ? 'processing' : 'waiting';
  return { payment: 'confirmed', report, delivery: 'waiting' };
}

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const session = request.headers.get('x-placa-session') || '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(session)) return Response.json({ code: 'UNAUTHORIZED' }, { status: 401, headers });
    const owner = subjectDigest(session, process.env.REQUEST_GUARD_SECRET || '');
    const body = z.object({ orderId: z.string().uuid() }).safeParse(await readSmallJson(request));
    if (!body.success) return Response.json({ code: 'INVALID_REQUEST' }, { status: 400, headers });
    if (!await allowRequest('order-status', owner, 12)) return Response.json({ code: 'LIMITED' }, { status: 429, headers });

    const { rows: [row] } = await database().query<OrderRow>(
      `SELECT o.id, o.product_code, o.status, generation.status AS generation, delivery.status AS delivery
       FROM orders o
       LEFT JOIN jobs generation ON generation.order_id = o.id AND generation.kind = 'generate-report'
       LEFT JOIN jobs delivery ON delivery.order_id = o.id AND delivery.kind = 'deliver-report'
       WHERE o.id = $1 AND o.owner_hash = $2`,
      [body.data.orderId, owner],
    );
    if (!row) return Response.json({ code: 'NOT_FOUND' }, { status: 404, headers });

    const steps = progress(row);
    const status = row.status === 'paid' && steps.report === 'review' ? 'failed' : row.status;
    return Response.json({ id: row.id, status, product: row.product_code, progress: steps }, { headers });
  } catch {
    return Response.json({ code: 'UNAVAILABLE' }, { status: 503, headers });
  }
}
