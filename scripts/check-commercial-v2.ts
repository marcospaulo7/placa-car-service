import { approvedCommercialPlan, commercialV2Enabled } from '../modules/catalog/application/commercial-plans.ts';
import { vehiclePreviewConfiguration } from '../modules/consultations/application/preview-release.ts';
import { createCredProSandbox } from '../modules/vehicles/infrastructure/credpro-sandbox.ts';
import { positiveCents } from '../modules/vehicles/application/history-config.ts';

const env = process.env;
function sandboxConfigured() {
  try {
    createCredProSandbox(env);
    return true;
  } catch {
    return false;
  }
}

function approvedPrice(plan: 'technical' | 'full', value: string | undefined) {
  const price = positiveCents(value);
  return price !== undefined && approvedCommercialPlan(plan, price, env) !== undefined;
}

const checks = {
  catalogV2: commercialV2Enabled(env),
  previewConfiguration: Boolean(vehiclePreviewConfiguration(env)),
  credProSandboxConfiguration: sandboxConfigured(),
  technicalCompositionApproved: approvedPrice('technical', env.COMMERCIAL_V2_TECHNICAL_APPROVED_PRICE_CENTS),
  fullCompositionApproved: approvedPrice('full', env.COMMERCIAL_V2_FULL_APPROVED_PRICE_CENTS),
};

console.log(JSON.stringify(checks, null, 2));
// Configuration checks only. Provider calls, account state, funding and sale readiness require independent validation.
