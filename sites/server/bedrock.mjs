// Amazon Bedrock (Converse API). Used when AI_PROVIDER=bedrock, which is how the app runs on AWS.
// BEDROCK_MODEL_ID picks the model; the default is Claude Haiku 4.5 through a cross-region inference profile.
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

const client = new BedrockRuntimeClient({});
const MODEL_ID = process.env.BEDROCK_MODEL_ID || 'global.anthropic.claude-haiku-4-5-20251001-v1:0';
const FORMATS = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };

function toBlocks(content) {
  if (typeof content === 'string') return [{ text: content }];
  return content.map((b) =>
    b.type === 'image'
      ? { image: { format: FORMATS[b.mediaType] || 'jpeg', source: { bytes: Buffer.from(b.data, 'base64') } } }
      : { text: b.text }
  );
}

export async function callBedrock({ system, content, maxTokens, history = [], timeoutMs, httpError }) {
  const messages = [
    ...history.map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: [{ text: h.text }] })),
    { role: 'user', content: toBlocks(content) },
  ];
  try {
    const out = await client.send(
      new ConverseCommand({
        modelId: MODEL_ID,
        system: [{ text: system }],
        messages,
        inferenceConfig: { maxTokens },
      }),
      { abortSignal: AbortSignal.timeout(timeoutMs) }
    );
    return (out.output?.message?.content || [])
      .map((c) => c.text || '')
      .join('\n')
      .trim();
  } catch (err) {
    console.error(`Bedrock ${err.name}: ${err.message}`);
    if (err.name === 'TimeoutError' || err.name === 'AbortError') throw httpError(504, 'Model took too long');
    throw httpError(502, `Model call failed (Bedrock ${err.name})`);
  }
}
