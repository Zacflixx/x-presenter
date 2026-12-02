import { kindFromText, kindName, parseLabelLine } from './labels';
import type { LabelInfo } from './labels';
import { DEFAULT_MAX_LINES, splitLines } from './slides';
import type { ChordMark, ParsedSong, Section, SectionKind, SongFormat, TextLine } from './types';

export interface ParseOptions {
  /** Overrides any title found in the text. */
  readonly title?: string;
  readonly maxLinesPerSlide?: number;
}

export const UNTITLED = 'Untitled song';

// ---------- chords ----------

const CHORD_RE = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M)?\d{0,2}(?:(?:sus|add)\d{0,2})?(?:\/[A-G][#b]?)?$/;

export function isChord(token: string): boolean {
  return CHORD_RE.test(token.trim());
}

/** Removes inline chords such as [G] or [Am7] from a line, leaving other bracketed text alone. */
export function stripChords(line: string): string {
  return line
    .replace(/\[([^\]]*)\]/g, (whole, inner: string) => (isChord(inner) ? '' : whole))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Splits a ChordPro line such as "Be [D]Thou my [G]Vision" into its words and the chords over them.
 * Extra spaces are tidied, and each chord keeps its place in the tidied text.
 * Square brackets that are not chords (such as "[softly]") stay in the text.
 */
export function splitChordLine(line: string): TextLine {
  let text = '';
  const chords: ChordMark[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line.charAt(i);
    if (ch === '[') {
      const close = line.indexOf(']', i);
      const inner = close === -1 ? '' : line.slice(i + 1, close);
      if (close !== -1 && isChord(inner)) {
        chords.push({ at: text.length, name: inner.trim() });
        i = close + 1;
        continue;
      }
    }
    if (/\s/.test(ch)) {
      if (text.length > 0 && !text.endsWith(' ')) text += ' ';
    } else {
      text += ch;
    }
    i++;
  }
  const trimmed = text.endsWith(' ') ? text.slice(0, -1) : text;
  if (trimmed === '') return { text: '', chords: [] };
  return { text: trimmed, chords: chords.map((c) => ({ at: Math.min(c.at, trimmed.length), name: c.name })) };
}

// ---------- block building ----------

interface Block {
  label: LabelInfo | null;
  /** Kind to use when the label has to be invented. */
  kind: SectionKind;
  paragraphs: TextLine[][];
}

class BlockBuilder {
  readonly blocks: Block[] = [];
  private current: Block | null = null;

  start(label: LabelInfo | null, kind: SectionKind = 'verse'): void {
    this.close();
    this.current = { label, kind: label?.kind ?? kind, paragraphs: [[]] };
  }

  addLine(line: TextLine, defaultKind: SectionKind = 'verse'): void {
    if (!this.current) this.start(null, defaultKind);
    const block = this.current;
    if (!block) return;
    const last = block.paragraphs[block.paragraphs.length - 1];
    if (last) last.push(line);
  }

  paragraphBreak(): void {
    const block = this.current;
    if (!block) return;
    const last = block.paragraphs[block.paragraphs.length - 1];
    if (last && last.length > 0) block.paragraphs.push([]);
  }

  /** A heading was seen but no lyrics yet, so a blank line must not close it. */
  hasPendingLabel(): boolean {
    const block = this.current;
    return block !== null && block.label !== null && block.paragraphs.every((p) => p.length === 0);
  }

  close(): void {
    const block = this.current;
    this.current = null;
    if (!block) return;
    block.paragraphs = block.paragraphs.filter((p) => p.length > 0);
    if (block.paragraphs.length > 0) this.blocks.push(block);
  }

  repeatLastOfKind(kind: SectionKind): void {
    this.close();
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const found = this.blocks[i];
      if (found && found.kind === kind) {
        this.blocks.push({
          label: found.label ?? { label: kindName(found.kind), kind: found.kind },
          kind: found.kind,
          paragraphs: found.paragraphs.map((p) => [...p])
        });
        return;
      }
    }
  }
}

function blocksToSections(blocks: readonly Block[], maxLines: number): Section[] {
  const counts: Partial<Record<SectionKind, number>> = {};
  const sections: Section[] = [];
  for (const block of blocks) {
    let label: string;
    if (block.label) {
      label = block.label.label;
      const m = /^Verse (\d+)$/.exec(label);
      if (block.label.kind === 'verse' && m?.[1]) {
        counts.verse = Math.max(counts.verse ?? 0, Number(m[1]));
      }
    } else {
      const n = (counts[block.kind] ?? 0) + 1;
      counts[block.kind] = n;
      label = block.kind === 'verse' || n > 1 ? `${kindName(block.kind)} ${n}` : kindName(block.kind);
    }
    const slides = block.paragraphs.flatMap((p) => splitLines(p, maxLines));
    if (slides.length === 0) continue;
    sections.push({ id: `s${sections.length}`, label, kind: block.kind, slides });
  }
  return sections;
}

// ---------- plain lyrics ----------

function parsePlain(lines: readonly string[]): Block[] {
  const builder = new BlockBuilder();
  for (const [index, raw] of lines.entries()) {
    const t = raw.trim();
    if (t === '') {
      if (!builder.hasPendingLabel()) builder.close();
      continue;
    }
    const label = parseLabelLine(t);
    if (label) {
      builder.start(label);
      continue;
    }
    builder.addLine({ text: t, chords: [], src: index });
  }
  builder.close();
  return builder.blocks;
}

// ---------- ChordPro ----------

const DIRECTIVE_RE = /^\{\s*([A-Za-z_]+)\s*(?::\s*(.*?))?\s*\}$/;

interface Environment {
  readonly kind: SectionKind;
  readonly label: LabelInfo | null;
}

const ENV_KINDS: Record<string, SectionKind> = {
  verse: 'verse',
  v: 'verse',
  chorus: 'chorus',
  c: 'chorus',
  bridge: 'bridge',
  b: 'bridge'
};

const SKIP_ENVS = new Set(['tab', 'grid', 't', 'g']);

interface ChordProResult {
  blocks: Block[];
  title: string | null;
  author: string | null;
  key: string | null;
  ccli: string | null;
  copyright: string | null;
}

function parseChordPro(lines: readonly string[]): ChordProResult {
  const builder = new BlockBuilder();
  let title: string | null = null;
  let author: string | null = null;
  let key: string | null = null;
  let ccli: string | null = null;
  let copyright: string | null = null;
  let env: Environment | null = null;
  let skipping = false;

  const labelFor = (value: string, fallbackKind: SectionKind): LabelInfo => {
    return parseLabelLine(value) ?? { label: value, kind: fallbackKind === 'other' ? kindFromText(value) : fallbackKind };
  };

  for (const [index, raw] of lines.entries()) {
    const t = raw.trim();
    if (t.startsWith('#')) continue;

    const directive = DIRECTIVE_RE.exec(t);
    if (directive) {
      const name = (directive[1] ?? '').toLowerCase();
      const value = (directive[2] ?? '').trim();
      const startMatch = /^start_of_(\w+)$/.exec(name);
      const endMatch = /^end_of_(\w+)$/.exec(name);
      const short = /^(sov|soc|sob|sot|sog|eov|eoc|eob|eot|eog)$/.exec(name);

      if (startMatch || (short && name.startsWith('so'))) {
        const envName = startMatch ? (startMatch[1] ?? '') : name.slice(2);
        if (SKIP_ENVS.has(envName)) {
          skipping = true;
          continue;
        }
        const kind = ENV_KINDS[envName] ?? 'other';
        const label = value ? labelFor(value, kind) : null;
        env = { kind, label };
        builder.start(label, kind);
      } else if (endMatch || short) {
        const envName = endMatch ? (endMatch[1] ?? '') : name.slice(2);
        if (SKIP_ENVS.has(envName)) skipping = false;
        else {
          builder.close();
          env = null;
        }
      } else if (name === 'title' || name === 't') {
        if (value) title = value;
      } else if (['artist', 'author', 'composer', 'lyricist'].includes(name)) {
        if (value && author === null) author = value;
      } else if (name === 'subtitle' || name === 'st') {
        if (value && author === null) author = value;
      } else if (name === 'key') {
        if (value) key = value;
      } else if (name === 'ccli' || name === 'ccli_number' || name === 'ccli_song') {
        if (value && ccli === null) ccli = value.slice(0, 20);
      } else if (name === 'copyright') {
        if (value && copyright === null) copyright = value.slice(0, 200);
      } else if (['comment', 'c', 'comment_italic', 'ci', 'comment_box', 'cb'].includes(name)) {
        if (value) {
          env = null;
          builder.start(labelFor(value, 'other'));
        }
      } else if (name === 'chorus') {
        builder.repeatLastOfKind('chorus');
      }
      continue;
    }

    if (skipping) continue;

    if (t === '') {
      if (env) builder.paragraphBreak();
      else if (!builder.hasPendingLabel()) builder.close();
      continue;
    }

    if (!env) {
      const label = parseLabelLine(t);
      if (label) {
        builder.start(label);
        continue;
      }
    }
    const lyric = splitChordLine(t);
    if (lyric.text === '') continue;
    builder.addLine({ ...lyric, src: index }, env?.kind ?? 'verse');
  }
  builder.close();
  return { blocks: builder.blocks, title, author, key, ccli, copyright };
}

// ---------- entry points ----------

export function detectFormat(source: string): SongFormat {
  for (const raw of source.split(/\r?\n/)) {
    const t = raw.trim();
    if (DIRECTIVE_RE.test(t)) return 'chordpro';
    for (const m of t.matchAll(/\[([^\]]*)\]/g)) {
      if (isChord(m[1] ?? '')) return 'chordpro';
    }
  }
  return 'plain';
}

export function parseSong(source: string, options: ParseOptions = {}): ParsedSong {
  const withoutBom = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const lines = withoutBom.split(/\r?\n/);
  const maxLines = options.maxLinesPerSlide ?? DEFAULT_MAX_LINES;
  const format = detectFormat(source);
  const explicitTitle = options.title?.trim() ?? '';

  if (format === 'chordpro') {
    const result = parseChordPro(lines);
    return {
      title: explicitTitle || result.title || UNTITLED,
      author: result.author,
      key: result.key,
      ...(result.ccli ? { ccli: result.ccli } : {}),
      ...(result.copyright ? { copyright: result.copyright } : {}),
      format,
      sections: blocksToSections(result.blocks, maxLines)
    };
  }
  return {
    title: explicitTitle || UNTITLED,
    author: null,
    key: null,
    format,
    sections: blocksToSections(parsePlain(lines), maxLines)
  };
}
