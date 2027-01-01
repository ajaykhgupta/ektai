import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { applyReply, parseReply } from './core/memory.ts';
import { buildPrompt } from './core/prompt.ts';
import { ask, AskFailed, type AskError } from './core/providers.ts';
import { speechPieces } from './core/speech.ts';
import type { Memory, Message, ProviderId, Settings } from './core/types.ts';
import { deleteKey, loadKey, saveKey } from './secrets';
import { addMessage, clearAll, loadMessages, loadValue, saveValue } from './storage';
import { strings } from './strings.ts';

const FREE_URL = process.env.EXPO_PUBLIC_FREE_URL;
const DEFAULTS: Settings = { lang: 'en', size: 1, source: 'free', keyFrom: null, readAloud: false };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function installId(): Promise<string> {
  const saved = await loadValue<string>('install');
  if (saved) return saved;
  const id = newId();
  await saveValue('install', id);
  return id;
}

const failure = (e: unknown): AskError => (e instanceof AskFailed ? e.code : 'other');

/**
 * State that is also readable at once. An answer can take many seconds, and by
 * then the person may have edited a memory or changed a setting; the code after
 * the wait must see what is true now, not what was true when it started.
 */
function useLive<T>(initial: T) {
  const [value, setValue] = useState(initial);
  const live = useRef(value);
  const set = useRef((next: T) => {
    live.current = next;
    setValue(next);
  }).current;
  return [value, live, set] as const;
}

export function useApp() {
  const [ready, setReady] = useState(false);
  const [messages, liveMessages, setMessages] = useLive<Message[]>([]);
  const [memories, liveMemories, setMemories] = useLive<Memory[]>([]);
  const [settings, liveSettings, setSettings] = useLive<Settings>(DEFAULTS);
  const [busy, liveBusy, setBusy] = useLive(false);
  const [error, setError] = useState<AskError | null>(null);
  const [speaking, liveSpeaking, setSpeaking] = useLive<number | null>(null);
  // Raised when all data is deleted, so a reply still on its way is dropped.
  const round = useRef(0);

  useEffect(() => {
    (async () => {
      const [m, k, s] = await Promise.all([
        loadMessages(), loadValue<Memory[]>('memories'), loadValue<Settings>('settings'),
      ]);
      setMessages(m);
      setMemories(k ?? []);
      setSettings({ ...DEFAULTS, ...s });
      setReady(true);
    })();
  }, []);

  const changeSettings = (change: Partial<Settings>) => {
    setSettings({ ...liveSettings.current, ...change });
    saveValue('settings', liveSettings.current);
  };

  const changeMemories = (change: (now: Memory[]) => Memory[]) => {
    setMemories(change(liveMemories.current));
    saveValue('memories', liveMemories.current);
  };

  const hush = () => {
    setSpeaking(null);
    Speech.stop();
  };

  const speak = (m: Message) => {
    const again = liveSpeaking.current === m.id;
    hush();
    const pieces = speechPieces(m.text);
    if (again || !pieces.length) return;
    setSpeaking(m.id);
    const done = () => { if (liveSpeaking.current === m.id) setSpeaking(null); };
    const language = /[\u0900-\u097F]/.test(m.text) ? 'hi-IN' : 'en-IN';
    pieces.forEach((piece, i) => {
      Speech.speak(piece, { language, onDone: i === pieces.length - 1 ? done : undefined, onError: done });
    });
  };

  /** Answer the last question in the chat. */
  const answer = async () => {
    if (liveBusy.current) return;
    const mine = round.current;
    const gone = () => mine !== round.current;
    setBusy(true);
    setError(null);
    try {
      const { source } = liveSettings.current;
      const key = source === 'free' ? '' : await loadKey();
      if (source !== 'free' && !key) throw new AskFailed('bad-key');
      const free = { url: FREE_URL, installId: await installId() };
      const prompt = buildPrompt(liveMessages.current, liveMemories.current);
      const reply = parseReply(await ask(source, key, prompt, free));
      if (gone()) return;
      const { memories: next, learned } = applyReply(liveMemories.current, reply, newId);
      if (learned.length || reply.forget.length) changeMemories(() => next);
      const text = reply.text || strings[liveSettings.current.lang].remembered;
      const saved = await addMessage({ role: 'assistant', text, at: Date.now(), learned });
      if (gone()) return;
      setMessages([...liveMessages.current, saved]);
      if (liveSettings.current.readAloud) speak(saved);
    } catch (e) {
      if (!gone()) setError(failure(e));
    } finally {
      if (!gone()) setBusy(false);
    }
  };

  const sending = useRef(false);
  const send = async (text: string) => {
    const question = text.trim();
    // Two quick taps must not send the question twice.
    if (!question || liveBusy.current || sending.current) return;
    sending.current = true;
    try {
      const saved = await addMessage({ role: 'user', text: question, at: Date.now() });
      setMessages([...liveMessages.current, saved]);
    } finally {
      sending.current = false;
    }
    await answer();
  };

  /** Try the key with a tiny question before keeping it. */
  const connect = async (provider: ProviderId, key: string): Promise<AskError | null> => {
    try {
      await ask(provider, key, { system: 'Reply with OK.', turns: [{ role: 'user', text: 'Hi' }] });
      await saveKey(key);
      changeSettings({ source: provider, keyFrom: provider });
      setError(null);
      return null;
    } catch (e) {
      return failure(e);
    }
  };

  const deleteEverything = async () => {
    round.current += 1;
    hush();
    await Promise.all([clearAll(), deleteKey()]);
    setMessages([]);
    setMemories([]);
    const { lang, size } = liveSettings.current;
    setSettings(DEFAULTS);
    changeSettings({ lang, size });
    setBusy(false);
    setError(null);
  };

  return {
    ready, messages, memories, settings, busy, error, speaking, t: strings[settings.lang],
    send, retry: answer, speak, hush, connect, changeSettings, changeMemories, deleteEverything,
  };
}

export type AppState = ReturnType<typeof useApp>;
