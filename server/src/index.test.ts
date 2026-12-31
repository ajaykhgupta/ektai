import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, test } from 'node:test';
import worker, { type Database, type Env } from './index.ts';

function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const db: Database = {
    prepare: (text) => ({
      bind: (...values) => ({
        first: async <T>() => (sql.prepare(text).get(...(values as string[])) as T) ?? null,
        run: async () => sql.prepare(text).run(...(values as string[])),
      }),
    }),
  };
  return { db, counts: () => Object.fromEntries(sql.prepare('SELECT who, count FROM usage').all().map((r) => [r.who, r.count])), sql };
}

const setup = (change: Partial<Env> = {}) => {
  const { db, counts, sql } = database();
  const env: Env = {
    OPENROUTER_KEY: 'secret-key', SALT: 's', MODELS: 'a:free,b:free', PER_PHONE: '2', PER_NETWORK: '3', PER_DAY: '100', DB: db, ...change,
  };
  return { env, counts, sql };
};

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/** Stand in for OpenRouter: each model gives text or an error status. */
function models(answers: Record<string, string | number>) {
  const asked: string[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const { model } = JSON.parse(init.body as string);
    asked.push(model);
    const a = answers[model];
    return typeof a === 'number'
      ? new Response('{}', { status: a })
      : Response.json({ choices: [{ message: { content: a } }] });
  }) as typeof fetch;
  return asked;
}

const question = { messages: [{ role: 'user', content: 'Hi' }] };
const post = (body: unknown = question, phone = 'phone-0001', ip = '1.1.1.1') =>
  new Request('https://free.example/', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'X-Install-Id': phone, 'CF-Connecting-IP': ip },
  });

test('a busy model is skipped and the next one answers', async () => {
  const { env } = setup();
  const asked = models({ 'a:free': 429, 'b:free': 'Hello' });
  const res = await worker.fetch(post(), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json() as any).choices[0].message.content, 'Hello');
  assert.deepEqual(asked, ['a:free', 'b:free']);
});

test('when every model is busy the question is not counted', async () => {
  const { env, counts } = setup();
  models({ 'a:free': 429, 'b:free': '' });
  assert.equal((await worker.fetch(post(), env)).status, 503);
  assert.deepEqual(Object.values(counts()), [0, 0, 0]);
});

test('each phone has a daily limit, and going over it costs others nothing', async () => {
  const { env, counts } = setup();
  const asked = models({ 'a:free': 'Hello' });
  const codes = [];
  for (let i = 0; i < 4; i += 1) codes.push((await worker.fetch(post(), env)).status);
  assert.deepEqual(codes, [200, 200, 429, 429]);
  assert.equal(asked.length, 2);
  assert.equal(counts().everyone, 2);
});

test('changing the install id does not get past the network limit', async () => {
  const { env } = setup();
  models({ 'a:free': 'Hello' });
  const codes = [];
  for (let i = 0; i < 4; i += 1) codes.push((await worker.fetch(post(question, `phone-000${i}`), env)).status);
  assert.deepEqual(codes, [200, 200, 200, 429]);
  assert.equal((await worker.fetch(post(question, 'phone-0009', '2.2.2.2'), env)).status, 200);
});

test('the limit for everyone together holds', async () => {
  const { env } = setup({ PER_DAY: '1' });
  models({ 'a:free': 'Hello' });
  assert.equal((await worker.fetch(post(), env)).status, 200);
  assert.equal((await worker.fetch(post(question, 'phone-0002', '2.2.2.2'), env)).status, 429);
});

test('a paid model is never called', async () => {
  const { env } = setup({ MODELS: 'expensive/model' });
  const asked = models({ 'expensive/model': 'Hello' });
  assert.equal((await worker.fetch(post(), env)).status, 503);
  assert.deepEqual(asked, []);
});

test('bad requests are refused before any model or counter is touched', async () => {
  const { env, counts } = setup();
  const asked = models({ 'a:free': 'Hello' });
  const bad = [
    'not json', {}, { messages: [] }, { messages: [{ role: 'tool', content: 'x' }] },
    { messages: [{ role: 'user', content: 5 }] }, { messages: [{ role: 'assistant', content: 'x' }] },
  ];
  for (const body of bad) assert.equal((await worker.fetch(post(body), env)).status, 400);
  assert.equal((await worker.fetch(post(question, 'x'), env)).status, 400);
  assert.equal((await worker.fetch(post({ messages: [{ role: 'user', content: 'x'.repeat(70_000) }] }), env)).status, 413);
  assert.equal((await worker.fetch(new Request('https://free.example/'), env)).status, 405);
  assert.deepEqual([asked.length, Object.keys(counts()).length], [0, 0]);
});

test('only counts are stored: no messages, and no plain IP address', async () => {
  const { env, sql } = setup();
  models({ 'a:free': 'Hello' });
  await worker.fetch(post({ messages: [{ role: 'user', content: 'my secret question' }] }), env);
  const stored = JSON.stringify(sql.prepare('SELECT * FROM usage').all());
  assert.doesNotMatch(stored, /secret|1\.1\.1\.1/);
});

test('old counts are deleted', async () => {
  const { env, sql, counts } = setup();
  sql.exec("INSERT INTO usage VALUES ('2020-01-01', 'everyone', 9)");
  await worker.scheduled(null, env);
  assert.deepEqual(counts(), {});
});
