import { ExpoSpeechRecognitionModule as Recognizer, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useEffect, useState } from 'react';
import type { Lang } from './core/types.ts';

export type VoiceProblem = 'no-permission' | 'not-heard' | 'unavailable';

const problemFor = (code: string): VoiceProblem | null => {
  if (code === 'aborted') return null;
  if (code === 'not-allowed') return 'no-permission';
  if (code === 'no-speech') return 'not-heard';
  return 'unavailable';
};

/** Listens for one question and hands over the words as they are recognised. */
export function useVoice(lang: Lang, onWords: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<VoiceProblem | null>(null);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('nomatch', () => setProblem('not-heard'));
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    setProblem(problemFor(e.error));
  });
  useSpeechRecognitionEvent('result', (e) => {
    const words = e.results[0]?.transcript;
    if (words) onWords(words);
  });
  useEffect(() => () => Recognizer.abort(), []);

  const start = async () => {
    setProblem(null);
    try {
      if (!Recognizer.isRecognitionAvailable()) return setProblem('unavailable');
      const { granted } = await Recognizer.requestPermissionsAsync();
      if (!granted) return setProblem('no-permission');
      Recognizer.start({ lang: lang === 'hi' ? 'hi-IN' : 'en-IN', interimResults: true, continuous: false });
    } catch {
      setProblem('unavailable');
    }
  };

  return { listening, problem, start, stop: () => Recognizer.stop(), clearProblem: () => setProblem(null) };
}
