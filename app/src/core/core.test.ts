import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyReply, parseReply } from './memory.ts';
import { buildPrompt } from './prompt.ts';
import { ask, AskFailed, buildCall } from './providers.ts';
import { reportLink } from './report.ts';
import type { Memory, Message, Source } from './types.ts';

const chat = (...texts: string[]): Message[] =>
  texts.map((text, i) => ({ id: i + 1, role: i % 2 ? 'assistant' : 'user', text, at: i }));

test('a 500-message chat stays small and still carries preferences', () => {
  const texts = Array.from({ length: 501 }, (_, i) => `message number ${i} ${'x'.repeat(200)}`);
  const memories: Memory[] = [{ id: '1', kind: 'style', text: 'Keep answers short' }];
  const p = buildPrompt(chat(...texts), memories);
  const size = p.system.length + p.turns.reduce((n, t) => n + t.text.length, 0);
  assert.ok(size < 10_000, `prompt was ${size} characters`);
  assert.match(p.system, /Keep answers short/);
  assert.equal(p.turns[0].role, 'user');
  assert.equal(p.turns.at(-1)!.text, texts[500]);
});

test('an old message on the same subject is brought back, in Hindi too', () => {
  const filler = Array.from({ length: 200 }, () => 'z'.repeat(100));
  const p = buildPrompt(chat('मेरी बेटी को मूँगफली से एलर्जी है', 'ठीक है', ...filler, 'मूँगफली वाला नाश्ता ठीक है?'), []);
  assert.match(p.system, /मेरी बेटी को मूँगफली से एलर्जी है/);
});

test('one very long question is still sent whole', () => {
  const long = 'y'.repeat(20_000);
  const p = buildPrompt(chat('a', 'b', long), []);
  assert.deepEqual(p.turns, [{ role: 'user', text: long }]);
});

test('questions left without a reply are joined, so turns alternate', () => {
  const m = chat('first');
  m.push({ id: 2, role: 'user', text: 'second', at: 1 });
  assert.deepEqual(buildPrompt(m, []).turns, [{ role: 'user', text: 'first\nsecond' }]);
});

test('memory tags are stored and hidden from the person', () => {
  const r = parseReply('ठीक है।\n[[remember:style:छोटे जवाब]]\n[[remember:about:Likes tea]]\n[[forget:Long answers]]');
  assert.equal(r.text, 'ठीक है।');
  assert.deepEqual(r.remember, [{ kind: 'style', text: 'छोटे जवाब' }, { kind: 'about', text: 'Likes tea' }]);
  assert.deepEqual(r.forget, ['Long answers']);
  assert.equal(parseReply('Hello [[remember:style:sho').text, 'Hello');
  assert.equal(parseReply('Use [[brackets]] freely').text, 'Use [[brackets]] freely');
});

test('markdown is shown as plain text, and sums are left alone', () => {
  const { text } = parseReply('## Steps\n**1. Open** the app\n* Tap **HD**\n- Send\n2 * 3 * 4 = 24');
  assert.equal(text, 'Steps\n1. Open the app\n• Tap HD\n• Send\n2 * 3 * 4 = 24');
});

test('memories are replaced and never repeated', () => {
  let n = 0;
  const id = () => String(++n);
  const old: Memory[] = [{ id: 'a', kind: 'style', text: 'Keep answers short' }];
  const r = applyReply(old, parseReply('Ok [[forget:keep answers short]][[remember:style:Long answers]][[remember:style:long answers]]'), id);
  assert.deepEqual(r.memories, [{ id: '1', kind: 'style', text: 'Long answers' }]);
  assert.deepEqual(r.learned, ['Long answers']);
  assert.equal(old.length, 1);
});

const prompt = { system: 'S', turns: [{ role: 'user' as const, text: 'Hi' }] };
const answer = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const failsWith = (code: string) => (e: unknown) => e instanceof AskFailed && e.code === code;

test('a key is only ever sent to its own provider', () => {
  const hosts: [Source, string][] = [
    ['claude', 'api.anthropic.com'], ['openai', 'api.openai.com'],
    ['deepseek', 'api.deepseek.com'], ['openrouter', 'openrouter.ai'],
  ];
  for (const [source, host] of hosts) assert.equal(new URL(buildCall(source, 'k', prompt).url).host, host);
  assert.doesNotMatch(JSON.stringify(buildCall('free', 'secret', prompt, { url: 'https://free.example', installId: 'phone-1' })), /secret/);
});

test('answers are read from both API formats', async () => {
  const claude = { content: [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: 'Hello' }] };
  assert.equal(await ask('claude', 'k', prompt, undefined, answer(200, claude)), 'Hello');
  assert.equal(await ask('openai', 'k', prompt, undefined, answer(200, { choices: [{ message: { content: 'Hey' } }] })), 'Hey');
});

test('failures become errors the app can explain', async () => {
  await assert.rejects(ask('openai', 'k', prompt, undefined, answer(401, {})), failsWith('bad-key'));
  await assert.rejects(ask('openai', 'k', prompt, undefined, answer(429, {})), failsWith('limit'));
  await assert.rejects(ask('openai', 'k', prompt, undefined, answer(503, {})), failsWith('busy'));
  await assert.rejects(ask('openai', 'k', prompt, undefined, answer(200, { choices: [] })), failsWith('other'));
  await assert.rejects(ask('free', '', prompt), failsWith('free-not-ready'));
  const down = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
  await assert.rejects(ask('openai', 'k', prompt, undefined, down), failsWith('offline'));
});

test('a report carries the question and answer, cut short, in any script', () => {
  const link = reportLink('help@example.com', 'गलत जवाब', 'A & B?', '😀'.repeat(2000));
  const params = new URLSearchParams(link.split('?')[1]);
  assert.ok(link.startsWith('mailto:help@example.com?subject='));
  assert.equal(params.get('subject'), 'गलत जवाब');
  assert.match(params.get('body')!, /Q: A & B\?/);
  assert.equal([...params.get('body')!.matchAll(/😀/gu)].length, 600);
});
