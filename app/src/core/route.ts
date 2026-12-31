import type { Prompt } from './types.ts';

const LONG = 280;

/**
 * Beginnings of words that mark a question worth the stronger model: reasoning,
 * writing and planning, and subjects where a wrong answer can hurt someone.
 */
const HARD = [
  'why', 'explain', 'compare', 'difference', 'better', 'plan', 'write', 'letter', 'essay', 'calculat', 'step by step',
  'medicine', 'tablet', 'dose', 'pain', 'doctor', 'pregnan', 'fever', 'symptom', 'suicid',
  'legal', 'court', 'police', 'lawyer', 'contract', 'tax', 'loan', 'invest', 'insurance', 'scam', 'fraud',
  'kyun', 'kyu', 'samjha', 'farak', 'fark', 'behtar', 'likh', 'hisab', 'dawa', 'dawai', 'goli', 'dard', 'bukhar',
  'kanoon', 'vakil', 'nivesh', 'karz', 'bima', 'thagi',
  'क्यों', 'समझा', 'फ़र्क', 'फर्क', 'अंतर', 'तुलना', 'बेहतर', 'योजना', 'लिख', 'अर्ज़ी', 'अर्जी', 'हिसाब',
  'दवा', 'गोली', 'दर्द', 'डॉक्टर', 'बुखार', 'गर्भ', 'लक्षण', 'आत्महत्या',
  'कानून', 'क़ानून', 'वकील', 'पुलिस', 'अदालत', 'कोर्ट', 'टैक्स', 'लोन', 'कर्ज', 'निवेश', 'बीमा', 'ठगी', 'फ्रॉड', 'धोखा',
];

const spaced = (text: string) => ` ${text.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')} `;
const STEMS = HARD.map((word) => spaced(word).trimEnd());

function looksHard(text: string): boolean {
  if (text.length > LONG) return true;
  if ((text.match(/\d+([.,]\d+)*/g) ?? []).length >= 2) return true;
  const words = spaced(text);
  return STEMS.some((stem) => words.includes(stem));
}

/** Should this go to the stronger model? "Tell me more" is as hard as what it follows. */
export function isHard({ turns }: Prompt): boolean {
  const questions = turns.filter((t) => t.role === 'user').slice(-2).map((t) => t.text);
  const last = questions[questions.length - 1] ?? '';
  const followUp = last.trim().split(/\s+/).length <= 3;
  return looksHard(last) || (followUp && questions.length > 1 && looksHard(questions[0]));
}
