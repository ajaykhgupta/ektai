import type { Memory } from './types.ts';

const MAX_MEMORIES = 100;
const TAG = /\[\[(remember:(style|about)|forget):([^\]]+)\]\]/g;

export type Reply = {
  text: string;
  remember: { kind: Memory['kind']; text: string }[];
  forget: string[];
};

/** Split a model reply into what the person sees and what we store. */
export function parseReply(raw: string): Reply {
  const remember: Reply['remember'] = [];
  const forget: string[] = [];
  for (const [, , kind, value] of raw.matchAll(TAG)) {
    const text = value.trim();
    if (!text) continue;
    if (kind) remember.push({ kind: kind as Memory['kind'], text });
    else forget.push(text);
  }
  // A reply cut off mid-tag must not show the half-written tag.
  const text = raw.replace(TAG, '').replace(/\[\[(remember|forget)[^\]]*\]?$/, '').trim();
  return { text, remember, forget };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function applyReply(memories: Memory[], reply: Reply, newId: () => string) {
  let next = memories.filter((m) => !reply.forget.some((f) => same(f, m.text)));
  const learned: string[] = [];
  for (const { kind, text } of reply.remember) {
    if (next.some((m) => same(m.text, text))) continue;
    next.push({ id: newId(), kind, text });
    learned.push(text);
  }
  next = next.slice(-MAX_MEMORIES);
  return { memories: next, learned };
}
