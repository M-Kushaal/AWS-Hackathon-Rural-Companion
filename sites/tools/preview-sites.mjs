import http from 'node:http';
import { loadWorker, memoryBucket } from './node-worker.mjs';
import { loadLocalEnv } from '../server/env.mjs';

if (process.argv.includes('--live')) loadLocalEnv('../AWS/app/.env');
const worker = await loadWorker({ ...process.env, AI_PROVIDER: 'gemini', SNAPSHOTS: memoryBucket() });
const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 6_000_000) { res.writeHead(413); res.end(); return; }
      chunks.push(chunk);
    }
    const response = await worker.fetch(new Request(`http://127.0.0.1:4173${req.url}`, { method: req.method, headers: { ...req.headers, 'oai-authenticated-user-id': 'local-preview' }, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(500); res.end('Preview error'); }
});
server.listen(4173, '127.0.0.1', () => console.log('Sites Worker preview: http://127.0.0.1:4173'));
