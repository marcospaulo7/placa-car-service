import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const plan = z.enum(['provenance', 'complete']);
const token = z.string().min(1).max(512);
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('consult') }).strict(),
  z.object({ action: z.literal('order'), plan, consultationToken: token }).strict(),
  z.object({ action: z.literal('confirm'), orderToken: token }).strict(),
  z.object({ action: z.literal('report'), recoveryCode: token }).strict(),
]);

const claims = z.object({
  kind: z.enum(['consultation', 'order', 'report']),
  id: z.string().uuid(),
  expires: z.number().int(),
  plan: plan.optional(),
}).strict();

type Claims = z.infer<typeof claims>;
type Plan = z.infer<typeof plan>;
const plans = {
  provenance: { code: 'provenance', name: 'Procedência', priceCents: 1290 },
  complete: { code: 'complete', name: 'Completo', priceCents: 2490 },
} as const;
const vehicle = { plate: 'Ilustrativa', make: 'Marca Exemplo', model: 'Compacto', year: 2020 };
const evidence = {
  auction: { status: 'found', details: { occurrenceCount: 1 } },
  accident: { status: 'not_found' },
  theft: { status: 'unavailable' },
  restrictions: { status: 'unavailable' },
} as const;

const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

function signature(encoded: string, secret: string) {
  return createHmac('sha256', secret).update('placa-car:demo-flow:' + encoded).digest('base64url');
}

function sign(state: Claims, secret: string) {
  const encoded = Buffer.from(JSON.stringify(state)).toString('base64url');
  return encoded + '.' + signature(encoded, secret);
}

function verify(value: string, kind: Claims['kind'], secret: string) {
  const [encoded, supplied, ...extra] = value.split('.');
  if (!encoded || !supplied || extra.length || !/^[A-Za-z0-9_-]+$/.test(encoded) ||
      !/^[A-Za-z0-9_-]{43}$/.test(supplied)) return null;
  const expected = signature(encoded, secret);
  if (!timingSafeEqual(Buffer.from(expected, 'ascii'), Buffer.from(supplied, 'ascii'))) return null;
  try {
    const decoded = claims.safeParse(JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')));
    return decoded.success && decoded.data.kind === kind && decoded.data.expires > Date.now()
      ? decoded.data : null;
  } catch {
    return null;
  }
}

function mockReport(code: Plan) {
  if (code === 'provenance') return { ...evidence, vehicleDetails: vehicle };
  return {
    ...evidence,
    vehicleDetails: {
      ...vehicle,
      technical: { Câmbio: 'Manual', Combustível: 'Flex' },
      fipe: [{ month: '12/2026', priceCents: 6400000 }],
    },
  };
}

export async function POST(request: Request) {
  const secret = process.env.REQUEST_GUARD_SECRET ?? '';
  if (process.env.DEMO_FLOW_ENABLED !== 'true' || Buffer.byteLength(secret) < 32 || /^PLACEHOLDER/i.test(secret)) {
    return Response.json({ code: 'DEMO_DISABLED' }, { status: 404, headers });
  }

  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ code: 'INVALID_REQUEST' }, { status: 400, headers });

  const data = parsed.data;
  switch (data.action) {
    case 'consult': {
      const consultationToken = sign({ kind: 'consultation', id: randomUUID(), expires: Date.now() + 30 * 60_000 }, secret);
      return Response.json({ simulated: true, vehicle, plans: Object.values(plans), consultationToken }, { headers });
    }
    case 'order': {
      const consultation = verify(data.consultationToken, 'consultation', secret);
      if (!consultation) break;
      const order = { ...consultation, kind: 'order', plan: data.plan } as const;
      return Response.json({
        simulated: true, status: 'pending', plan: plans[data.plan], orderToken: sign(order, secret),
      }, { headers });
    }
    case 'confirm': {
      const order = verify(data.orderToken, 'order', secret);
      if (!order?.plan) break;
      const recoveryCode = sign({ ...order, kind: 'report' }, secret);
      return Response.json({
        simulated: true,
        status: 'ready',
        notification: { simulated: true, sent: false, recoveryCode },
      }, { headers });
    }
    case 'report': {
      const report = verify(data.recoveryCode, 'report', secret);
      if (!report?.plan) break;
      return Response.json({ simulated: true, plan: plans[report.plan], report: mockReport(report.plan) }, { headers });
    }
  }
  return Response.json({ code: 'DEMO_EXPIRED_OR_INVALID' }, { status: 410, headers });
}
