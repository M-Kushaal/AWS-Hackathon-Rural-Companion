import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { SSMClient } from '@aws-sdk/client-ssm';

// Exercise the real Lambda loader with the real SDK command class; stub only transport.
// No credentials, AWS requests or paid model calls are involved.
const originalSend = SSMClient.prototype.send;
after(() => { SSMClient.prototype.send = originalSend; });
const event = { rawPath: '/not-found', requestContext: { http: { method: 'GET' } } };
let instance = 0;
async function freshHandler() {
  process.env.SECRETS_PREFIX = '/fixture/';
  process.env.GEMINI_API_KEY = '';
  process.env.DATA_GOV_MANDI_API_KEY = '';
  process.env.AI_GLOBAL_LIMIT_PER_MIN = '0';
  return (await import(`../server/lambda.mjs?secrets-test=${++instance}`)).handler;
}

test('SSM loader follows all pages and shares one total timeout budget', async () => {
  const commands = [];
  const signals = [];
  SSMClient.prototype.send = async (command, options) => {
    commands.push(command.input);
    signals.push(options.abortSignal);
    return command.input.NextToken
      ? { Parameters: [{ Name: '/fixture/gemini-key', Value: 'fixture-gemini' }] }
      : { Parameters: [{ Name: '/fixture/data-gov-key', Value: 'fixture-data' }], NextToken: 'page-two' };
  };
  const handler = await freshHandler();
  assert.equal((await handler(event)).statusCode, 404);
  assert.equal(commands.length, 2);
  assert.equal(commands[1].NextToken, 'page-two');
  assert.equal(signals[0], signals[1]);
  assert.equal(process.env.DATA_GOV_MANDI_API_KEY, 'fixture-data');
  assert.equal(process.env.GEMINI_API_KEY, 'fixture-gemini');
  await handler(event);
  assert.equal(commands.length, 2, 'completed secret loading is reused by a warm environment');
});

test('an empty best-effort page with a continuation token does not finish loading early', async () => {
  let calls = 0;
  SSMClient.prototype.send = async (command) => {
    calls++;
    return command.input.NextToken
      ? { Parameters: [{ Name: '/fixture/gemini-key', Value: 'fixture-gemini' }] }
      : { Parameters: [], NextToken: 'after-empty-page' };
  };
  const handler = await freshHandler();
  await handler(event);
  assert.equal(calls, 2);
  assert.equal(process.env.GEMINI_API_KEY, 'fixture-gemini');
});

test('a failed later page is retried on the next invocation', async () => {
  let calls = 0;
  SSMClient.prototype.send = async (command) => {
    calls++;
    if (calls === 2) throw Object.assign(new Error('Fixture temporary SSM failure'), { name: 'TimeoutError' });
    return command.input.NextToken
      ? { Parameters: [{ Name: '/fixture/gemini-key', Value: 'fixture-gemini' }] }
      : { Parameters: [{ Name: '/fixture/data-gov-key', Value: 'fixture-data' }], NextToken: 'page-two' };
  };
  const handler = await freshHandler();
  await handler(event);
  assert.equal(calls, 2);
  assert.equal(process.env.GEMINI_API_KEY, '');
  await handler(event);
  assert.equal(calls, 4);
  assert.equal(process.env.GEMINI_API_KEY, 'fixture-gemini');
});
