export type Lang = 'en' | 'hi';
export type ProviderId = 'claude' | 'openai' | 'deepseek' | 'openrouter';
export type Source = 'free' | ProviderId;

export type Message = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  /** What the app remembered from this reply, shown as a note under it. */
  learned?: string[];
};

export type Memory = { id: string; kind: 'style' | 'about'; text: string };

export type Settings = {
  lang: Lang;
  size: 0 | 1 | 2;
  source: Source;
  /** Whose API key is saved on this phone, even while the free AI is in use. */
  keyFrom: ProviderId | null;
  readAloud: boolean;
};

export type Prompt = {
  system: string;
  turns: { role: 'user' | 'assistant'; text: string }[];
};
