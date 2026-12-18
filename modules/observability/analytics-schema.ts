export const browserCommerceEvents = [
  'landing_page_viewed', 'vehicle_preview_started', 'vehicle_preview_completed', 'vehicle_preview_failed',
  'locked_field_clicked', 'report_cta_clicked', 'technical_report_cta_clicked', 'full_report_cta_clicked', 'plan_selected',
  'email_auth_started', 'report_downloaded', 'my_reports_accessed', 'feature_unavailable_viewed', 'report_feedback_submitted',
] as const;
export const serverCommerceEvents = [
  'email_otp_verified', 'checkout_started', 'payment_approved', 'payment_failed',
  'report_processing_started', 'report_generated', 'report_generation_failed', 'report_viewed',
  'provider_request_started', 'provider_request_completed', 'provider_request_failed',
  'provider_insufficient_balance', 'provider_balance_low', 'provider_balance_reconciled',
  'provider_credit_added', 'provider_charge_confirmed', 'provider_charge_uncertain',
  'provider_refund_received', 'free_budget_exhausted', 'cache_hit', 'cache_miss', 'cache_expired',
  'vehicle_data_refreshed', 'turnstile_validation_failed', 'rate_limit_exceeded', 'provider_circuit_breaker_opened', 'otp_validation_failed', 'authorization_denied',
] as const;

export type ServerCommerceEvent = typeof serverCommerceEvents[number];
type CampaignEnvironment = Readonly<Record<string, string | undefined>>;
type Scalar = string | number | boolean | string[];

const reportFields = {
  dados_tecnicos: ['specifications', 'engine', 'performance', 'fuel', 'transmission', 'equipment'],
  fipe: ['fipe_current', 'fipe_history'],
  procedencia: ['auction', 'accident', 'theft', 'recall', 'lien'],
} as const;
const reportFieldValues = Object.values(reportFields).flat();

export function checkoutAttribution(raw: unknown) {
  if (!raw || typeof raw !== 'object' || !('first' in raw) || !('last' in raw)) return undefined;
  function field(interest: unknown) {
    if (!interest || typeof interest !== 'object' || !('field' in interest) || !('category' in interest) ||
        typeof interest.category !== 'string' || !Object.hasOwn(reportFields, interest.category)) return undefined;
    const allowed: readonly unknown[] = reportFields[interest.category as keyof typeof reportFields];
    return typeof interest.field === 'string' && allowed.includes(interest.field) ? interest.field : undefined;
  }
  const first = field(raw.first);
  const last = field(raw.last);
  return first && last ? { first_cta_field: first, last_cta_field: last } : undefined;
}

const dimensions = {
  feedback: ['helpful','partially_helpful','not_helpful'],
  field: reportFieldValues,
  first_cta_field: reportFieldValues,
  last_cta_field: reportFieldValues,
  cta_source: ['locked_field', 'plan_card'],
  plan: ['free', 'basic', 'provenance', 'complete', 'technical', 'full'],
  category: ['dados_tecnicos', 'chassi', 'renavam', 'fipe', 'procedencia', 'recall', 'leilao',
    'sinistro', 'roubo_furto', 'restricoes', 'gravame', 'debitos', 'historico', 'identificacao'],
  reason: ['not_found', 'limited', 'unavailable', 'turnstile_required', 'turnstile_invalid',
    'turnstile_unavailable', 'provider_failed', 'capacity', 'invalid_request', 'insufficient_balance',
    'budget_exhausted', 'rate_limited', 'timeout', 'charge_uncertain', 'rejected', 'cancelled',
    'refunded', 'partial_refund', 'duplicate', 'disabled', 'review', 'not_allowed'],
  provider: ['apiplacas', 'placadata', 'credpro', 'mercado_pago', 'resend'],
  endpoint: ['vehicle_identity', 'vehicle-technical', 'vehicle-research', 'preview', 'basic', 'technical', 'full', 'history', 'balance', 'checkout', 'webhook', 'report'],
  environment: ['production', 'sandbox', 'offline'],
  source: ['local', 'external'],
  device: ['mobile', 'tablet', 'desktop'],
  utmSource: ['google', 'bing', 'meta', 'facebook', 'instagram', 'tiktok', 'youtube', 'whatsapp', 'direct', 'referral'],
  utmMedium: ['cpc', 'paid', 'paid_search', 'paid_social', 'organic', 'social', 'email', 'referral', 'none'],
  channel: ['paid_search', 'paid_social', 'organic', 'social', 'email', 'referral', 'direct', 'other'],
} as const;

const providerGroups = new Set([
  'placa','basico','dados-basicos','ficha','historico-fipe','leilao','leilao_completo',
  'sinistro','roubo_furto','recall','gravame','renajud',
]);

const commonBrowserFields = ['plan', 'category', 'field', 'cta_source', 'feedback', 'reason', 'device', 'utmSource', 'utmMedium', 'utmCampaign', 'channel', 'durationMs'];
const numericLimits = {
  durationMs: 300_000, httpStatus: 599, costCents: 100_000_000, avoidedCostCents: 100_000_000, balanceCents: 100_000_000, revenueCents: 100_000_000,
} as const;

export function sanitizeCommerceProperties(raw: unknown, source: 'browser' | 'server', env: CampaignEnvironment = process.env) {
  const result: Record<string, Scalar> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const [key, value] of Object.entries(raw)) {
    if (source === 'browser' && !commonBrowserFields.includes(key)) continue;
    if (key === 'groups' && source === 'server' && Array.isArray(value)) {
      const approved = [...new Set(value.filter((group): group is string =>
        typeof group === 'string' && providerGroups.has(group)))].sort();
      if (approved.length) result[key] = approved;
    } else if (Object.hasOwn(dimensions, key) && typeof value === 'string' &&
        (dimensions[key as keyof typeof dimensions] as readonly string[]).includes(value)) {
      result[key] = value;
    } else if (key === 'utmCampaign' && typeof value === 'string' && /^[a-z][a-z_]{1,39}$/.test(value)) {
      const campaigns = env.POSTHOG_ALLOWED_UTM_CAMPAIGNS?.split(',').map(campaign => campaign.trim()) ?? [];
      if (campaigns.includes(value)) result[key] = value;
    } else if (Object.hasOwn(numericLimits, key) && typeof value === 'number' &&
        Number.isSafeInteger(value) && value >= (key === 'httpStatus' ? 100 : 0) &&
        value <= numericLimits[key as keyof typeof numericLimits]) {
      result[key] = value;
    }
  }
  return result;
}
