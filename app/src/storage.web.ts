// Browser version of storage.ts, used for development.
import type { Message } from './core/types.ts';

const PREFIX = 'ektai:';

export async function loadValue<T>(key: string): Promise<T | null> {
  const value = localStorage.getItem(PREFIX + key);
  return value ? JSON.parse(value) : null;
}

export async function saveValue(key: string, value: unknown): Promise<void> {
  localStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export async function loadMessages(): Promise<Message[]> {
  return (await loadValue<Message[]>('messages')) ?? [];
}

export async function addMessage(m: Omit<Message, 'id'>): Promise<Message> {
  const all = await loadMessages();
  const saved = { ...m, id: (all[all.length - 1]?.id ?? 0) + 1 };
  await saveValue('messages', [...all, saved]);
  return saved;
}

export async function clearAll(): Promise<void> {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  }
}
