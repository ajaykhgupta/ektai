/**
 * The free AI behind Ektai. It keeps our OpenRouter key off people's phones,
 * moves to the next free model when one is busy, and shares the daily quota
 * fairly. Messages pass through and are never stored or logged.
 */
export type Env = {
  OPENROUTER_KEY: string;
  /** Mixed into the stored IP hash so it cannot be looked up. */
  SALT: string;
  /** Comma-separated, first choice first. */
  MODELS: string;
  PER_PHONE: string;
  PER_NETWORK: string;
  PER_DAY: string;
  DB: Database;
};

/** The part of Cloudflare D1 used here. */
export type Database = {
  prepare(sql: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> } };
};

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

const MAX_BODY = 60_000;
const MAX_MESSAGES = 60;
const MAX_ANSWER_TOKENS = 1500;
const MODEL_TIMEOUT_MS = 18_000;
/** The app gives up after 60 seconds, so stop starting new attempts before that. */
const LAST_START_MS = 38_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, X-Install-Id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: CORS });
const refuse = (status: number, error: string) => reply(status, { error });

function readMessages(raw: string): ChatMessage[] | null {
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const list = data?.messages;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_MESSAGES) return null;
  const ok = list.every((m) => ['system', 'user', 'assistant'].includes(m?.role) && typeof m.content === 'string');
  if (!ok || list[list.length - 1].role !== 'user') return null;
  return list.map(({ role, content }) => ({ role, content }));
}

async function hash(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function change(db: Database, day: string, who: string, by: 1 | -1): Promise<number> {
  const row = await db.prepare(
    `INSERT INTO usage (day, who, count) VALUES (?1, ?2, ?3)
     ON CONFLICT (day, who) DO UPDATE SET count = count + ?3 RETURNING count`,
  ).bind(day, who, by).first<{ count: number }>();
  return row?.count ?? 0;
}

async function askModel(env: Env, model: string, messages: ChatMessage[]): Promise<string | null> {
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENROUTER_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, max_tokens: MAX_ANSWER_TOKENS }),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data: any = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim() ? text : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'POST') return refuse(405, 'use POST');

    const raw = await request.text();
    if (raw.length > MAX_BODY) return refuse(413, 'too long');
    const messages = readMessages(raw);
    if (!messages) return refuse(400, 'bad messages');
    const phone = request.headers.get('X-Install-Id') ?? '';
    if (!/^[\w-]{8,64}$/.test(phone)) return refuse(400, 'missing install id');

    // An install id is easy to change, so each network has its own, higher limit.
    // Limits are checked in this order; the shared one last, so that a person
    // who is over their own limit never uses up anyone else's.
    const day = new Date().toISOString().slice(0, 10);
    const network = await hash(`${env.SALT}:${request.headers.get('CF-Connecting-IP') ?? ''}`);
    const counted: string[] = [];
    const giveBack = () => Promise.all(counted.map((who) => change(env.DB, day, who, -1)));
    for (const [who, limit] of [
      [`phone:${phone}`, env.PER_PHONE], [`network:${network}`, env.PER_NETWORK], ['everyone', env.PER_DAY],
    ]) {
      counted.push(who);
      if ((await change(env.DB, day, who, 1)) > Number(limit)) {
        await giveBack();
        return refuse(429, 'daily limit');
      }
    }

    const started = Date.now();
    for (const model of env.MODELS.split(',').map((m) => m.trim()).filter(Boolean)) {
      // Only free models: a typo in the settings must never start costing money.
      if (!model.endsWith(':free')) continue;
      if (Date.now() - started > LAST_START_MS) break;
      const content = await askModel(env, model, messages);
      if (content) return reply(200, { choices: [{ message: { role: 'assistant', content } }] });
    }
    await giveBack();
    return refuse(503, 'busy');
  },

  /** Daily: forget old counts. */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await env.DB.prepare('DELETE FROM usage WHERE day < ?1').bind(yesterday).run();
  },
};
