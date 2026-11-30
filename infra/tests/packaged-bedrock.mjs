import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import http2 from 'node:http2';
import { once } from 'node:events';

// Exercise the bundled AWS SDK against a loopback-only Converse fixture. This validates
// serialization and dynamic SDK initialization without an AWS account, model call, or charge.
export async function verifyPackagedBedrock(handler, event) {
  const requests = [];
  const sessions = new Set();
  const fixtureReply = 'The packaged Bedrock response was read successfully.';
  const server = http2.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    requests.push({ method: request.method, path: request.url, body: JSON.parse(Buffer.concat(chunks).toString('utf8')), fakeCredentials: request.headers.authorization?.includes('Credential=review-access-key/') });
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ output: { message: { role: 'assistant', content: [{ text: fixtureReply }] } }, stopReason: 'end_turn', usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, metrics: { latencyMs: 1 } }));
  });
  server.on('session', (session) => { sessions.add(session); session.once('close', () => sessions.delete(session)); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const fixtureOrigin = `http://127.0.0.1:${server.address().port}`;
  const originalHttp = http.request;
  const originalHttps = https.request;
  const originalConnect = http2.connect;
  http.request = function (options, ...args) {
    const target = typeof options === 'string' || options instanceof URL ? new URL(options) : new URL(`${options.protocol || 'http:'}//${options.hostname || options.host}:${options.port || 80}`);
    if (target.origin !== fixtureOrigin) throw new Error('Only the loopback fixture is allowed in this smoke test');
    return originalHttp.call(this, options, ...args);
  };
  https.request = () => { throw new Error('External network calls are prohibited in this smoke test'); };
  http2.connect = function (authority, ...args) {
    if (new URL(authority).origin !== fixtureOrigin) throw new Error('Only the loopback fixture is allowed in this smoke test');
    return originalConnect.call(this, authority, ...args);
  };
  Object.assign(process.env, {
    AI_PROVIDER: 'bedrock', BEDROCK_MODEL_ID: 'review-model', AWS_REGION: 'ap-south-1',
    AWS_ACCESS_KEY_ID: 'review-access-key', AWS_SECRET_ACCESS_KEY: 'review-secret-key', AWS_SESSION_TOKEN: '', AWS_PROFILE: '',
    AWS_ENDPOINT_URL: fixtureOrigin, AWS_ENDPOINT_URL_BEDROCK_RUNTIME: fixtureOrigin,
    AWS_EC2_METADATA_DISABLED: 'true', AWS_IGNORE_CONFIGURED_ENDPOINT_URLS: 'false', AWS_USE_FIPS_ENDPOINT: 'false', AWS_USE_DUALSTACK_ENDPOINT: 'false',
  });
  try {
    const question = 'How should I store onions?';
    const answer = await handler(event('/api/ask', JSON.stringify({ question, lang: 'en' })));
    assert.equal(answer.statusCode, 200);
    assert.equal(JSON.parse(answer.body).answer, fixtureReply);
    const imageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6bCMAAAAASUVORK5CYII=';
    const photo = await handler(event('/api/crop', JSON.stringify({ imageBase64, mediaType: 'image/png', symptoms: 'Leaf spots', lang: 'en' })));
    assert.equal(photo.statusCode, 200);
    assert.equal(JSON.parse(photo.body).answer, fixtureReply);
    assert.equal(requests.length, 2);
    assert(requests.every((request) => request.method === 'POST' && request.path.endsWith('/converse') && request.fakeCredentials));
    assert.equal(requests[0].body.messages.at(-1).content[0].text, question);
    const image = requests[1].body.messages.at(-1).content.find((part) => part.image)?.image;
    assert.equal(image.format, 'png');
    assert.equal(image.source.bytes, imageBase64);
    console.log('PASS: packaged Bedrock text and photo paths serialize Converse requests and consume responses through a loopback fixture with fake credentials.');
  } finally {
    http.request = originalHttp;
    https.request = originalHttps;
    http2.connect = originalConnect;
    for (const session of sessions) session.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}
