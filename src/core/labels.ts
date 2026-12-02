import type { SectionKind } from './types';

export interface LabelInfo {
  readonly label: string;
  readonly kind: SectionKind;
}

const WORD_KINDS: Record<string, SectionKind> = {
  verse: 'verse',
  chorus: 'chorus',
  refrain: 'chorus',
  prechorus: 'prechorus',
  bridge: 'bridge',
  tag: 'tag',
  intro: 'intro',
  outro: 'outro',
  ending: 'outro',
  coda: 'outro',
  interlude: 'other'
};

const KIND_NAMES: Record<SectionKind, string> = {
  verse: 'Verse',
  chorus: 'Chorus',
  prechorus: 'Pre-chorus',
  bridge: 'Bridge',
  tag: 'Tag',
  intro: 'Intro',
  outro: 'Outro',
  other: 'Section'
};

const SHORT_KINDS: Record<string, SectionKind> = { v: 'verse', c: 'chorus', b: 'bridge' };

const SHORT_PREFIX: Record<SectionKind, string> = {
  verse: 'V',
  chorus: 'C',
  prechorus: 'PC',
  bridge: 'B',
  tag: 'T',
  intro: 'I',
  outro: 'E',
  other: ''
};

/** Short chip text for a section: "Verse 2" becomes V2, "Chorus" becomes C. */
export function shortLabel(label: string, kind: SectionKind): string {
  const number = /(\d+)$/.exec(label)?.[1] ?? '';
  const prefix = SHORT_PREFIX[kind];
  if (prefix) return `${prefix}${number}`;
  // Sections without a standard letter (Notice, Reading, Interlude) keep their name if it is short.
  return label.length <= 10 ? label : label.slice(0, 2);
}

export function kindName(kind: SectionKind): string {
  return KIND_NAMES[kind];
}

/** Works out the kind of a free-text label such as "Verse 2" or "Final chorus". */
export function kindFromText(text: string): SectionKind {
  const t = text.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/pre ?-?chorus/.test(t)) return 'prechorus';
  if (/\b(chorus|refrain)\b/.test(t)) return 'chorus';
  if (/\bverse\b/.test(t)) return 'verse';
  if (/\bbridge\b/.test(t)) return 'bridge';
  if (/\btag\b/.test(t)) return 'tag';
  if (/\bintro\b/.test(t)) return 'intro';
  if (/\b(outro|ending|coda)\b/.test(t)) return 'outro';
  return 'other';
}

/**
 * If the whole line is a section heading ("Verse 1", "[Chorus]", "Bridge:", "v2"),
 * returns the tidy label and kind. Otherwise null.
 */
export function parseLabelLine(line: string): LabelInfo | null {
  const stripped = line
    .trim()
    .replace(/^[[(]\s*/, '')
    .replace(/\s*[\])]$/, '')
    .replace(/:$/, '')
    .trim();
  if (stripped.length === 0 || stripped.length > 30) return null;

  const match = /^([A-Za-z]+(?:[ -]?[Cc]horus)?)\s*(\d{1,2})?$/.exec(stripped);
  if (!match) return null;
  const word = (match[1] ?? '').toLowerCase().replace(/[ -]/g, '');
  const num = match[2];

  const short = SHORT_KINDS[word];
  if (short !== undefined && num !== undefined) {
    return { kind: short, label: `${KIND_NAMES[short]} ${num}` };
  }
  const kind = WORD_KINDS[word];
  if (kind === undefined) return null;
  const name = KIND_NAMES[kind];
  const label = word === 'ending' ? 'Ending' : word === 'coda' ? 'Coda' : word === 'interlude' ? 'Interlude' : name;
  return { kind, label: num !== undefined ? `${label} ${num}` : label };
}
