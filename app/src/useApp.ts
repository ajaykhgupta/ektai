import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyReply, parseReply } from './core/memory.ts';
import { buildPrompt } from './core/prompt.ts';
import { ask, AskFailed, type AskError } from './core/providers.ts';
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

export function useApp() {
  const [ready, setReady] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [settings, setSettings] = useState(DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AskError | null>(null);
  const [speaking, setSpeaking] = useState<number | null>(null);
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

  const changeSettings = useCallback((change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    saveValue('settings', next);
  }, [settings]);

  const changeMemories = useCallback((next: Memory[]) => {
    setMemories(next);
    saveValue('memories', next);
  }, []);

  const speak = useCallback((m: Message) => {
    Speech.stop();
    if (speaking === m.id) return setSpeaking(null);
    const done = () => setSpeaking((now) => (now === m.id ? null : now));
    setSpeaking(m.id);
    Speech.speak(m.text, {
      language: /[\u0900-\u097F]/.test(m.text) ? 'hi-IN' : 'en-IN', onDone: done, onStopped: done, onError: done,
    });
  }, [speaking]);

  const hush = useCallback(() => {
    Speech.stop();
    setSpeaking(null);
  }, []);

  const answer = useCallback(async (history: Message[]) => {
    const mine = round.current;
    setBusy(true);
    setError(null);
    try {
      const key = settings.source === 'free' ? '' : await loadKey();
      if (settings.source !== 'free' && !key) throw new AskFailed('bad-key');
      const free = { url: FREE_URL, installId: await installId() };
      const reply = parseReply(await ask(settings.source, key, buildPrompt(history, memories), free));
      if (mine !== round.current) return;
      const next = applyReply(memories, reply, newId);
      if (next.learned.length || reply.forget.length) changeMemories(next.memories);
      const text = reply.text || strings[settings.lang].remembered;
      const saved = await addMessage({ role: 'assistant', text, at: Date.now(), learned: next.learned });
      setMessages([...history, saved]);
      if (settings.readAloud) speak(saved);
    } catch (e) {
      if (mine === round.current) setError(failure(e));
    } finally {
      if (mine === round.current) setBusy(false);
    }
  }, [settings, memories, changeMemories, speak]);

  const send = useCallback(async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const saved = await addMessage({ role: 'user', text: question, at: Date.now() });
    const history = [...messages, saved];
    setMessages(history);
    await answer(history);
  }, [busy, messages, answer]);

  /** Try the key with a tiny question before keeping it. */
  const connect = useCallback(async (provider: ProviderId, key: string): Promise<AskError | null> => {
    try {
      await ask(provider, key, { system: 'Reply with OK.', turns: [{ role: 'user', text: 'Hi' }] });
      await saveKey(key);
      changeSettings({ source: provider, keyFrom: provider });
      setError(null);
      return null;
    } catch (e) {
      return failure(e);
    }
  }, [changeSettings]);

  const deleteEverything = useCallback(async () => {
    round.current += 1;
    Speech.stop();
    await Promise.all([clearAll(), deleteKey()]);
    setMessages([]);
    setMemories([]);
    setSettings({ ...DEFAULTS, lang: settings.lang, size: settings.size });
    await saveValue('settings', { ...DEFAULTS, lang: settings.lang, size: settings.size });
    setBusy(false);
    setError(null);
    setSpeaking(null);
  }, [settings]);

  return {
    ready, messages, memories, settings, busy, error, speaking, t: strings[settings.lang],
    send, retry: () => answer(messages), speak, hush, connect, changeSettings, changeMemories, deleteEverything,
  };
}

export type AppState = ReturnType<typeof useApp>;
