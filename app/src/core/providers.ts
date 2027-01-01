import { isHard } from './route.ts';
import type { Prompt, ProviderId, Source } from './types.ts';

export type AskError = 'bad-key' | 'limit' | 'busy' | 'slow' | 'offline' | 'free-not-ready' | 'other';

export class AskFailed extends Error {
  code: AskError;
  constructor(code: AskError) {
    super(code);
    this.code = code;
  }
}

const TIMEOUT_MS = 60_000;

/** Everyday questions go to `easy`, which is quick and cheap; the rest to `hard`. */
const PROVIDERS: Record<ProviderId, { url: string; easy: string; hard: string }> = {
  claude: { url: 'https://api.anthropic.com/v1/messages', easy: 'claude-haiku-5-5', hard: 'claude-sonnet-5-6' },
  openai: { url: 'https://api.openai.com/v1/chat/completions', easy: 'gpt-6-luna', hard: 'gpt-6.2-sol' },
  deepseek: { url: 'https://api.deepseek.com/chat/completions', easy: 'deepseek-flash', hard: 'deepseek-v4-pro' },
  // Free models only: a person's OpenRouter credit is never spent without asking.
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    easy: 'nvidia/nemotron-3-ultra-550b-a55b:free', hard: 'prime-intellect/intellect-4:free',
  },
};

export type Call = { url: string; headers: Record<string, string>; body: unknown };
/** Where the free AI is, and the random id it counts this phone's questions by. */
export type Free = { url?: string; installId: string };

/**
 * The request for one provider. The free service speaks the same chat format as
 * the others; our own key for it lives on that server, never in the app.
 */
export function buildCall(source: Source, key: string, prompt: Prompt, free?: Free, hard = false): Call {
  const messages = prompt.turns.map((t) => ({ role: t.role, content: t.text }));
  if (source === 'claude') {
    return {
      url: PROVIDERS.claude.url,
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: { model: PROVIDERS.claude[hard ? 'hard' : 'easy'], max_tokens: 4096, system: prompt.system, messages },
    };
  }
  const withSystem = [{ role: 'system', content: prompt.system }, ...messages];
  if (source === 'free') {
    if (!free?.url) throw new AskFailed('free-not-ready');
    return { url: free.url, headers: { 'X-Install-Id': free.installId }, body: { messages: withSystem } };
  }
  const { url, ...model } = PROVIDERS[source];
  return {
    url,
    headers: { Authorization: `Bearer ${key}` },
    body: { model: model[hard ? 'hard' : 'easy'], messages: withSystem },
  };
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
  source: Source, key: string, prompt: Prompt, free?: Free, doFetch: typeof fetch = fetch, timeout = TIMEOUT_MS,
): Promise<string> {
  const hard = source !== 'free' && isHard(prompt);
  try {
    return await askOnce(buildCall(source, key, prompt, free, hard), source, doFetch, timeout);
  } catch (e) {
    // The stronger model may be busy or not open to this account; the everyday one still answers.
    if (!hard || (e instanceof AskFailed && (e.code === 'offline' || e.code === 'slow'))) throw e;
    return askOnce(buildCall(source, key, prompt, free), source, doFetch, timeout);
  }
}

async function askOnce(call: Call, source: Source, doFetch: typeof fetch, timeout: number): Promise<string> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  try {
    let response: Response;
    try {
      response = await doFetch(call.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...call.headers },
        body: JSON.stringify(call.body),
        signal: stop.signal,
      });
    } catch {
      throw new AskFailed(stop.signal.aborted ? 'slow' : 'offline');
    }
    if (!response.ok) throw new AskFailed(errorFor(response.status));
    let text: string;
    try {
      text = readText(source, await response.json());
    } catch {
      throw new AskFailed(stop.signal.aborted ? 'slow' : 'other');
    }
    if (!text.trim()) throw new AskFailed('other');
    return text;
  } finally {
    clearTimeout(timer);
  }
}
