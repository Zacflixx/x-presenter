/**
 * Editing a slide's words in place. A slide remembers which lines of the song's text it came from
 * (`src`), so the edit goes back into the song itself and the library keeps it.
 */

const MAX_LINES = 14;

/**
 * Puts `text` in place of the lines of `source` listed in `src`. The new lines go where the first old line was;
 * everything else (headings, other slides, {directives}, notes) is left exactly as it was.
 * Returns null when the new text has no words, or when `src` does not fit the song.
 */
export function replaceSlideText(source: string, src: readonly number[], text: string): string | null {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const first = src[0];
  if (first === undefined || src.some((n, i) => !Number.isInteger(n) || n < 0 || n >= lines.length || (i > 0 && n <= (src[i - 1] ?? -1)))) return null;
  const fresh = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim() !== '')
    .slice(0, MAX_LINES);
  if (fresh.length === 0) return null;
  const drop = new Set(src);
  const out: string[] = [];
  lines.forEach((line, index) => {
    if (index === first) out.push(...fresh);
    if (!drop.has(index)) out.push(line);
  });
  return out.join(eol);
}
