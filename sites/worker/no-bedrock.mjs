export function callBedrock() {
  throw Object.assign(new Error('This deployment uses Gemini. AWS is not configured.'), { status: 503 });
}
