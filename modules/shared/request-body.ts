export async function readSmallBody(request: Request, maxBytes = 4096): Promise<string | null> {
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) return null;

  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  let expired = false;
  const timeout = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => undefined);
  }, 5000);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
    if (expired) return null;
    return new TextDecoder().decode(bytes.subarray(0, length));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}

export async function readSmallJson(request: Request): Promise<Record<string, unknown> | null> {
  const body = await readSmallBody(request);
  if (body === null) return null;
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}
