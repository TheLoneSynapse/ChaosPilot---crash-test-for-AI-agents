import { timingSafeEqual } from 'node:crypto';

export const validToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(value);

export function authorize(header, token) {
  if (typeof header !== 'string' || !token) return false;
  const actual = Buffer.from(header);
  const expected = Buffer.from('Bearer ' + token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const limits = { provider: 32, model: 200, systemPrompt: 8000, task: 8000, scenarios: 3 };

export function validRunBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  return Object.entries(body).every(([key, value]) =>
    Object.hasOwn(limits, key) && typeof value === 'string' && value.length <= limits[key])
    && [undefined, 'vultr', 'openai-compatible'].includes(body.provider)
    && [undefined, 'all'].includes(body.scenarios);
}

export function providerConfig(provider, model, env = process.env) {
  if (provider !== 'vultr' && provider !== 'openai-compatible') return null;
  const external = provider === 'openai-compatible';
  const endpoint = external ? env.EXTERNAL_BASE_URL || 'https://api.openai.com/v1' : 'https://api.vultrinference.com/v1';
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
  return {
    provider,
    apiKey: external ? env.EXTERNAL_API_KEY : env.VULTR_INFERENCE_KEY,
    model: model || (external ? env.EXTERNAL_MODEL : env.VULTR_INFERENCE_MODEL),
    baseURL: url.href.replace(/\/$/, ''),
  };
}
