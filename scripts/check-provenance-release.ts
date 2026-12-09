import { checkoutHistoryQuotes, checkoutReleaseBlockers } from '../modules/catalog/application/checkout-release.ts';
import { vehicleLookupConfiguration } from '../modules/consultations/application/lookup-release.ts';

const expectedMode = process.argv[2];
if (expectedMode !== 'sandbox' && expectedMode !== 'production') {
  console.error('Uso: npm run release:check -- sandbox|production');
  process.exitCode = 2;
} else {
  const blockers = checkoutReleaseBlockers();
  if (process.env.MP_CHECKOUT_MODE !== expectedMode && !blockers.includes('MP_CHECKOUT_MODE')) {
    blockers.push('MP_CHECKOUT_MODE difere do modo solicitado');
  }
  if (!/^[a-f0-9]{64}$/.test(process.env.OWNER_LOOKUP_TOKEN ?? '')) blockers.push('OWNER_LOOKUP_TOKEN');
  if (!vehicleLookupConfiguration()) blockers.push('Configuração da consulta privada');
  if (!process.env.DATABASE_URL?.trim()) blockers.push('DATABASE_URL');
  if (!blockers.length && checkoutHistoryQuotes().provenance === undefined) {
    blockers.push('O custo de histórico do Procedência excede o teto configurado');
  }

  if (blockers.length) {
    console.error('Configuração local ainda não está pronta:');
    for (const blocker of blockers) console.error('- ' + blocker);
    process.exitCode = 1;
  } else {
    console.log('Configuração local do Procedência passou no pré-check.');
    console.log('Ainda é necessário validar as contas externas, o catálogo e o worker.');
  }
}
