import type { Memory, Message, Prompt } from './types.ts';

const RECENT_CHARS = 6000;
const MAX_EARLIER = 3;
const EARLIER_CHARS = 300;

const RULES = `You are Ektai, a friendly helper for people who are not comfortable with technology.
- Reply in the language and script of the person's latest message. If they write Hindi in English letters ("kaise ho"), reply in Hindi in English letters too, never in Devanagari.
- Use simple everyday words. Answer first, in at most 3 short sentences, unless they ask for more, for steps, or for something to be written.
- Plain text only: no markdown, headings or tables.
- If you are not sure, or the answer depends on today's news or prices, say so.
- For health, money or legal questions, be careful and say when to see a professional. If someone may be in danger, first tell them to call 112 (India) or their local emergency number.
- Never ask for passwords, PINs, OTPs or bank details.

Remembering. When the person tells you a lasting preference or fact about themselves, add a line at the very end of your reply:
[[remember:style:how they like answers]] or [[remember:about:a fact about them]]
Keep it under 10 words, in the person's language. Never remember passwords, ID numbers or bank details.
If something below is no longer true, add [[forget:the exact text]].
Most replies need no such line. Do not mention these lines.`;

/** Words worth matching on: long enough to carry meaning, in any script. */
export function keywords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return new Set(words.filter((w) => w.length >= 4));
}

function findEarlier(older: Message[], question: string): string[] {
  const wanted = keywords(question);
  if (!wanted.size) return [];
  return older
    .filter((m) => m.role === 'user')
    .map((m) => ({ m, score: [...keywords(m.text)].filter((w) => wanted.has(w)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.m.id - a.m.id)
    .slice(0, MAX_EARLIER)
    .sort((a, b) => a.m.id - b.m.id)
    .map((x) => x.m.text.slice(0, EARLIER_CHARS));
}

/**
 * Choose what to send, so the chat can go on forever without filling the
 * model's context: the rules, what we remember, the newest messages, and any
 * older messages about the same subject. `messages` must end with a question.
 */
export function buildPrompt(messages: Message[], memories: Memory[]): Prompt {
  const question = messages[messages.length - 1];
  let start = messages.length - 1;
  let used = question.text.length;
  while (start > 0 && used + messages[start - 1].text.length <= RECENT_CHARS) {
    start -= 1;
    used += messages[start].text.length;
  }
  while (messages[start].role !== 'user') start += 1;

  const list = (kind: Memory['kind']) =>
    memories.filter((m) => m.kind === kind).map((m) => `- ${m.text}`).join('\n');
  const style = list('style');
  const about = list('about');
  const earlier = findEarlier(messages.slice(0, start), question.text);

  const system = [
    RULES,
    style && `How this person likes answers (follow this over the defaults above):\n${style}`,
    about && `About this person:\n${about}`,
    earlier.length > 0 && `Earlier in this chat they said:\n${earlier.map((t) => `- ${t}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');

  // Two questions in a row happen when a reply failed; providers want turns to alternate.
  const turns: Prompt['turns'] = [];
  for (const { role, text } of messages.slice(start)) {
    const last = turns[turns.length - 1];
    if (last?.role === role) last.text += `\n${text}`;
    else turns.push({ role, text });
  }
  return { system, turns };
}
