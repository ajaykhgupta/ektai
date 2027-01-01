/** Android refuses to speak more than about 4,000 letters at once. */
const MAX_PIECE = 3000;

/** Cut a long answer into pieces to speak one after another, at the end of a sentence if possible. */
export function speechPieces(text: string, max = MAX_PIECE): string[] {
  const pieces: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const part = rest.slice(0, max);
    const sentence = Math.max(part.lastIndexOf('।'), part.lastIndexOf('. '), part.lastIndexOf('? '), part.lastIndexOf('\n'));
    const space = part.lastIndexOf(' ');
    let end = sentence > max / 2 ? sentence + 1 : space > 0 ? space : max;
    // Never cut through an emoji.
    if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end -= 1;
    pieces.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}
