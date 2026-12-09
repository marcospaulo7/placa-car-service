export function appOrigin(value: string | undefined): URL {
  const url = new URL(value ?? '');
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.href !== url.origin + '/') {
    throw Error('INVALID_APP_ORIGIN');
  }
  return url;
}
