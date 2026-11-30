// One way to call the app's API. Errors come back as Error objects with a `kind`:
//   'network' (no connection or server down), 'limit' (too many requests), 'server' (the API said no).
// The body is parsed only when it is JSON, so a proxy error page never leaks a parser message.
export async function postJSON(path, body, { signal, timeoutMs = 65_000 } = {}) {
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);
  try {
    let res;
    try {
      const payload = JSON.stringify(body);
      const headers = { 'content-type': 'application/json' };
      if (import.meta.env?.PROD) {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
        headers['x-amz-content-sha256'] = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      }
      res = await fetch(path, {
        method: 'POST',
        headers,
        body: payload,
        signal: controller.signal,
      });
    } catch (err) {
      if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError');
      throw Object.assign(new Error('Could not reach the server'), { kind: 'network' });
    }
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    let data = null;
    try {
      if (isJson) data = await res.json();
    } catch {
      if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError');
      if (controller.signal.aborted) throw Object.assign(new Error('The server took too long to respond'), { kind: 'network' });
    }
    if (res.status === 429) throw Object.assign(new Error('Too many requests. Wait a minute and try again'), { kind: 'limit' });
    if (!res.ok || !data) {
      const reason = data?.error || (res.status >= 500 ? 'The server is not responding' : `Request failed (${res.status})`);
      throw Object.assign(new Error(reason), { kind: res.status >= 500 ? 'network' : 'server' });
    }
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
