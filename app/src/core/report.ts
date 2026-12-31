const MAX_PART = 600;

/**
 * An email the person can read, change and send from their own mail app.
 * Nothing leaves the phone unless they press send there.
 */
export function reportLink(email: string, subject: string, question: string, answer: string): string {
  const cut = (text: string) => {
    const letters = [...text];
    return letters.length > MAX_PART ? `${letters.slice(0, MAX_PART).join('')}…` : text;
  };
  const body = `\n\n---\nQ: ${cut(question)}\n\nA: ${cut(answer)}`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
