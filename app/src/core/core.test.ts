import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyReply, parseReply } from './memory.ts';
import { buildPrompt } from './prompt.ts';
import { ask, AskFailed, buildCall } from './providers.ts';
import { reportLink } from './report.ts';
import { isHard } from './route.ts';
import { speechPieces } from './speech.ts';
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

const asking = (...texts: string[]) => ({
  system: '', turns: texts.map((text, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, text })),
});

test('hard questions are told from everyday ones, in three ways of writing', () => {
  for (const q of ['Compare FD and RD', 'Papa ke seene mein dard hai', 'यह दवा कब लूँ?', 'मुझे क्यों नींद नहीं आती', 'What is 18% of 2360 plus 40?', 'x'.repeat(300)]) {
    assert.equal(isHard(asking(q)), true, q);
  }
  for (const q of ['Hello', 'What is the capital of France?', 'Aaj khane mein kya banau?', 'शुभ जन्मदिन', 'I live in Rewhyton', 'Meri syntax galat hai']) {
    assert.equal(isHard(asking(q)), false, q);
  }
});

test('a short follow-up is as hard as the question before it', () => {
  assert.equal(isHard(asking('Compare FD and RD', 'FD is...', 'Tell me more')), true);
  assert.equal(isHard(asking('Hello', 'Hi!', 'Tell me more')), false);
});

test('if the stronger model fails, the everyday one answers', async () => {
  const asked: string[] = [];
  const hard = asking('Compare FD and RD');
  const flaky = (async (_: string, init: RequestInit) => {
    const { model } = JSON.parse(init.body as string);
    asked.push(model);
    return asked.length === 1 ? new Response('{}', { status: 404 }) : Response.json({ choices: [{ message: { content: 'ok' } }] });
  }) as unknown as typeof fetch;
  assert.equal(await ask('openai', 'k', hard, undefined, flaky), 'ok');
  assert.deepEqual(asked, ['gpt-6.2-sol', 'gpt-6-luna']);
});

test('a slow answer is not mistaken for no internet, nor a broken one', async () => {
  const hangs = ((_: string, init: RequestInit) => new Promise((_ok, no) => {
    init.signal!.addEventListener('abort', () => no(new DOMException('', 'AbortError')));
  })) as unknown as typeof fetch;
  await assert.rejects(ask('openai', 'k', prompt, undefined, hangs, 20), failsWith('slow'));
  const broken = (async () => new Response('<html>')) as unknown as typeof fetch;
  await assert.rejects(ask('openai', 'k', prompt, undefined, broken), failsWith('other'));
});

test('long answers are spoken in pieces, with nothing lost', () => {
  const squash = (s: string) => s.replace(/\s/g, '');
  for (const text of ['यह एक वाक्य है। '.repeat(600), 'Word '.repeat(2000), 'x'.repeat(7000), '😀'.repeat(4000)]) {
    const pieces = speechPieces(text);
    assert.ok(pieces.length > 1 && pieces.every((p) => p.length <= 3000 && p.isWellFormed()));
    assert.equal(squash(pieces.join('')), squash(text));
  }
  assert.deepEqual(speechPieces('Hi'), ['Hi']);
  assert.deepEqual(speechPieces('  '), []);
});
