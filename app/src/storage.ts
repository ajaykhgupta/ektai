import * as SQLite from 'expo-sqlite';
import type { Message } from './core/types.ts';

const db = SQLite.openDatabaseSync('ektai.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, text TEXT NOT NULL,
    at INTEGER NOT NULL, learned TEXT);
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

type Row = Omit<Message, 'learned'> & { learned: string | null };

export async function loadMessages(): Promise<Message[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM messages ORDER BY id');
  return rows.map(({ learned, ...m }) => (learned ? { ...m, learned: JSON.parse(learned) } : m));
}

export async function addMessage(m: Omit<Message, 'id'>): Promise<Message> {
  const { lastInsertRowId } = await db.runAsync(
    'INSERT INTO messages (role, text, at, learned) VALUES (?, ?, ?, ?)',
    m.role, m.text, m.at, m.learned?.length ? JSON.stringify(m.learned) : null,
  );
  return { ...m, id: lastInsertRowId };
}

export async function loadValue<T>(key: string): Promise<T | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row ? JSON.parse(row.value) : null;
}

export async function saveValue(key: string, value: unknown): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

export async function clearAll(): Promise<void> {
  await db.execAsync('DELETE FROM messages; DELETE FROM kv;');
}
