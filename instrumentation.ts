export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.GUEST_INLINE_WORKER_ENABLED === 'true') {
    const { startGuestWorker } = await import('./modules/jobs/infrastructure/guest-loop');
    startGuestWorker();
  }
}
