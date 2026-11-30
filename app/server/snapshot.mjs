// Last non-empty price report per state, so the app has something to show before the day's
// reports arrive. On AWS (SNAPSHOT_TABLE set) it is a DynamoDB item; locally it is a file.
// The report is gzipped: a full day for one state can be larger than DynamoDB's 400 KB item limit.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const TABLE = process.env.SNAPSHOT_TABLE;
const dir = process.env.SNAPSHOT_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '.cache');
const fileFor = (state) => path.join(dir, `mandi-${state.toLowerCase().replace(/[^a-z]+/g, '-')}.json`);

let ddb; // created on first use, only on AWS
async function table() {
  if (!ddb) {
    const { DynamoDBClient, GetItemCommand, PutItemCommand, UpdateItemCommand } = await import('@aws-sdk/client-dynamodb');
    ddb = { client: new DynamoDBClient({}), GetItemCommand, PutItemCommand, UpdateItemCommand };
  }
  return ddb;
}

export async function takeAiRequestSlot(limit) {
  const minute = Math.floor(Date.now() / 60_000);
  const { client, UpdateItemCommand } = await table();
  try {
    await client.send(new UpdateItemCommand({
      TableName: TABLE,
      Key: { pk: { S: `ai-limit#${minute}` } },
      UpdateExpression: 'SET expiresAt = :expires ADD #count :one',
      ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
      ExpressionAttributeNames: { '#count': 'requestCount' },
      ExpressionAttributeValues: {
        ':expires': { N: String((minute + 60) * 60) },
        ':one': { N: '1' },
        ':limit': { N: String(limit) },
      },
    }), { abortSignal: AbortSignal.timeout(3_000) });
    return true;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return false;
    console.error('Could not check shared AI request limit', err.name);
    throw Object.assign(new Error('AI is temporarily unavailable. Try again shortly'), { status: 503 });
  }
}

export async function loadSnapshot(state) {
  try {
    if (TABLE) {
      const { client, GetItemCommand } = await table();
      const out = await client.send(new GetItemCommand({ TableName: TABLE, Key: { pk: { S: `mandi#${state}` } } }), { abortSignal: AbortSignal.timeout(3_000) });
      if (!out.Item?.data?.B) return null;
      return JSON.parse(zlib.gunzipSync(Buffer.from(out.Item.data.B)).toString('utf8'));
    }
    return JSON.parse(fs.readFileSync(fileFor(state), 'utf8'));
  } catch (err) {
    if (TABLE) console.error(`Snapshot read failed: ${err.message}`);
    return null;
  }
}

export async function saveSnapshot(state, snapshot) {
  try {
    if (TABLE) {
      const { client, PutItemCommand } = await table();
      await client.send(
        new PutItemCommand({
          TableName: TABLE,
          Item: {
            pk: { S: `mandi#${state}` },
            savedAt: { S: new Date().toISOString() },
            data: { B: zlib.gzipSync(JSON.stringify(snapshot)) },
          },
        }),
        { abortSignal: AbortSignal.timeout(3_000) }
      );
      return;
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fileFor(state), JSON.stringify(snapshot));
  } catch (err) {
    console.error(`Snapshot save failed: ${err.message}`); // keep serving; the live answer still goes out
  }
}
