// Official schema: https://www.data.gov.in/backend/dataapi/v1/swagger/9ef84268-d588-465a-a308-a864a43d0070
export async function fetchMandiReport({ apiKey, state, fetcher = (...args) => fetch(...args), timeoutMs = 15_000 }) {
  const records = [];
  const pageSize = 1000;
  const signal = AbortSignal.timeout(timeoutMs);
  for (let page = 0; page < 5; page++) {
    const params = new URLSearchParams({ 'api-key': apiKey, format: 'json', limit: String(pageSize), offset: String(page * pageSize) });
    params.set('filters[state.keyword]', state);
    let response;
    try {
      response = await fetcher(`https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params}`, { signal });
    } catch {
      throw new Error('The official price feed did not respond. Please try again later');
    }
    if (!response.ok) throw new Error(`The official price feed is unavailable (HTTP ${response.status})`);
    const body = await response.json();
    if (!Array.isArray(body.records)) throw new Error('The official price feed returned an invalid report');
    records.push(...body.records);
    const total = Number(body.total);
    if (body.records.length < pageSize || (Number.isFinite(total) && total > 0 && records.length >= total)) {
      return { records, truncated: false };
    }
  }
  return { records, truncated: true };
}
