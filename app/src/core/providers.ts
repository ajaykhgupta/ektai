import type { Prompt, ProviderId, Source } from './types.ts';

export type AskError = 'bad-key' | 'limit' | 'busy' | 'offline' | 'free-not-ready' | 'other';

export class AskFailed extends Error {
  code: AskError;
  constructor(code: AskError) {
    super(code);
    this.code = code;
  }
}

const TIMEOUT_MS = 60_000;

const CHAT_APIS: Record<Exclude<ProviderId, 'claude'>, { url: string; model: string }> = {
  openai: { url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-6-luna' },
  deepseek: { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-flash' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', model: 'z-ai/glm-5.3:free' },
};

export type Call = { url: string; headers: Record<string, string>; body: unknown };
/** Where the free AI is, and the random id it counts this phone's questions by. */
export type Free = { url?: string; installId: string };

/**
 * The request for one provider. The free service speaks the same chat format as
 * the others; our own key for it lives on that server, never in the app.
 */
export function buildCall(source: Source, key: string, prompt: Prompt, free?: Free): Call {
  const messages = prompt.turns.map((t) => ({ role: t.role, content: t.text }));
  if (source === 'claude') {
    return {
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: { model: 'claude-sonnet-5-6', max_tokens: 4096, system: prompt.system, messages },
    };
  }
  const withSystem = [{ role: 'system', content: prompt.system }, ...messages];
  if (source === 'free') {
    if (!free?.url) throw new AskFailed('free-not-ready');
    return { url: free.url, headers: { 'X-Install-Id': free.installId }, body: { messages: withSystem } };
  }
  const { url, model } = CHAT_APIS[source];
  return { url, headers: { Authorization: `Bearer ${key}` }, body: { model, messages: withSystem } };
}

export function readText(source: Source, data: any): string {
  if (source === 'claude') {
    return (data?.content ?? [])
      .filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('');
  }
  return data?.choices?.[0]?.message?.content ?? '';
}

export function errorFor(status: number): AskError {
  if (status === 401 || status === 403) return 'bad-key';
  if (status === 402 || status === 429) return 'limit';
  if (status === 503 || status === 529) return 'busy';
  return 'other';
}

export async function ask(
  source: Source, key: string, prompt: Prompt, free?: Free, doFetch: typeof fetch = fetch,
): Promise<string> {
  const call = buildCall(source, key, prompt, free);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    let response: Response;
    let data: unknown;
    try {
      response = await doFetch(call.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...call.headers },
        body: JSON.stringify(call.body),
        signal: stop.signal,
      });
      data = response.ok ? await response.json() : null;
    } catch {
      throw new AskFailed('offline');
    }
    if (!response.ok) throw new AskFailed(errorFor(response.status));
    const text = readText(source, data);
    if (!text.trim()) throw new AskFailed('other');
    return text;
  } finally {
    clearTimeout(timer);
  }
}
