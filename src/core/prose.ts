export const DEFAULT_MAX_CHARS = 170;

/** Breaks one long run of words into pieces of at most `max` characters, at spaces. */
function splitWords(text: string, max: number): string[] {
  const pieces: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    if (word === '') continue;
    if (current === '') current = word;
    else if (current.length + 1 + word.length <= max) current += ` ${word}`;
    else {
      pieces.push(current);
      current = word;
    }
  }
  if (current !== '') pieces.push(current);
  return pieces;
}

/**
 * Splits free text (a pasted reading or notice) into slide-sized pieces.
 * Blank lines always start a new slide. Inside a paragraph, sentences are packed together
 * up to `max` characters; a sentence longer than that is split at a space.
 */
export function splitProse(text: string, max: number = DEFAULT_MAX_CHARS): string[] {
  const limit = Math.max(40, Math.floor(max));
  const chunks: string[] = [];
  for (const paragraph of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const flat = paragraph.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (flat === '') continue;
    // A sentence ends at ". ", "! ", "? " or "; " (with any closing quote). Nothing is added or removed, so "e.g." stays as written.
    const sentences = flat.split(/(?<=[.!?;]["')\]’”]*)\s+/);
    let current = '';
    for (const raw of sentences) {
      const sentence = raw.trim();
      if (sentence === '') continue;
      if (sentence.length > limit) {
        if (current !== '') chunks.push(current);
        current = '';
        chunks.push(...splitWords(sentence, limit));
      } else if (current === '') {
        current = sentence;
      } else if (current.length + 1 + sentence.length <= limit) {
        current += ` ${sentence}`;
      } else {
        chunks.push(current);
        current = sentence;
      }
    }
    if (current !== '') chunks.push(current);
  }
  return chunks;
}
