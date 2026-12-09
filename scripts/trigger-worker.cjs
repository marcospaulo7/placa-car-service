async function main() {
  const secret = process.env.WORKER_TRIGGER_SECRET;
  const origin = new URL(process.env.WORKER_SERVICE_URL || '');
  if (!secret || Buffer.byteLength(secret) < 32 || secret.startsWith('PLACEHOLDER')) {
    throw Error('WORKER_SECRET_REQUIRED');
  }
  if (!['https:', 'http:'].includes(origin.protocol) ||
      !/^[a-z0-9-]+\.railway\.internal$/.test(origin.hostname) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw Error('PRIVATE_WORKER_URL_REQUIRED');
  }

  const response = await fetch(new URL('/api/internal/jobs/run', origin), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret },
    redirect: 'error',
    signal: AbortSignal.timeout(300_000),
  });
  if (!response.ok) throw Error('WORKER_REQUEST_FAILED');
  const { status } = await response.json();
  if (!['idle', 'disabled', 'maintained', 'done', 'review', 'retry'].includes(status)) {
    throw Error('INVALID_WORKER_RESPONSE');
  }
  console.log('Worker: ' + status);
}

main().catch(() => {
  console.error('Worker invocation failed. Check configuration and private service status.');
  process.exitCode = 1;
});
