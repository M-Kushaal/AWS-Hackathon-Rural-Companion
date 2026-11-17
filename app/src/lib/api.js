// One way to call the app's API. Errors come back as Error objects with a `kind`:
//   'network' (no connection or server down), 'limit' (too many requests), 'server' (the API said no).
// The body is parsed only when it is JSON, so a proxy error page never leaks a parser message.
export async function postJSON(path, body, { signal } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw Object.assign(new Error('Could not reach the server'), { kind: 'network' });
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;
  if (res.status === 429) throw Object.assign(new Error('Too many requests. Wait a minute and try again'), { kind: 'limit' });
  if (!res.ok || !data) {
    const reason = data?.error || (res.status >= 500 ? 'The server is not responding' : `Request failed (${res.status})`);
    throw Object.assign(new Error(reason), { kind: res.status >= 500 ? 'network' : 'server' });
  }
  return data;
}
