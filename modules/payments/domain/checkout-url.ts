export function checkoutMode(value: string | undefined) {
  if (value !== 'sandbox' && value !== 'production') throw Error('INVALID_CHECKOUT_MODE');
  return value;
}

export function checkoutUrl(value: unknown, mode: ReturnType<typeof checkoutMode>) {
  if (typeof value !== 'string') throw Error('INVALID_PREFERENCE');
  const url = new URL(value);
  const allowedHosts = mode === 'sandbox'
    ? ['sandbox.mercadopago.com.br', 'sandbox.mercadopago.com']
    : ['www.mercadopago.com.br', 'mercadopago.com.br'];
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowedHosts.includes(url.hostname)) {
    throw Error('INVALID_PREFERENCE');
  }
  return url.href;
}

export function preferenceUrl(preference: object, mode: ReturnType<typeof checkoutMode>) {
  const field = mode === 'sandbox' ? 'sandbox_init_point' : 'init_point';
  return checkoutUrl((preference as Record<string, unknown>)[field], mode);
}

export function paymentMatchesCheckout(payment: unknown, orderMode: unknown, configuredMode: unknown) {
  if (orderMode !== configuredMode || (orderMode !== 'sandbox' && orderMode !== 'production') ||
      typeof payment !== 'object' || payment === null || !('live_mode' in payment)) return false;
  return payment.live_mode === (orderMode === 'production');
}
