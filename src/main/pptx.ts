import { inflateRawSync } from 'node:zlib';

/**
 * Reads a PowerPoint (.pptx) file with no extra libraries. A .pptx is a zip file of XML parts, so this reads the zip
 * directly and picks out, for each slide in order, its text and its pictures. Google Slides, Keynote and Canva can all
 * export .pptx. It is a text-and-pictures import, not a copy of the design: fonts, colours, shapes and animations are
 * not carried over.
 *
 * Everything inside the file is untrusted. Nothing is ever written to disk by name (so a crafted file cannot place a
 * file anywhere), and the sizes are limited so a zip bomb cannot fill the memory.
 */

const MAX_ENTRIES = 4000;
const MAX_ENTRY_BYTES = 60 * 1024 * 1024;
const MAX_TOTAL_BYTES = 300 * 1024 * 1024;
const MAX_XML_BYTES = 5 * 1024 * 1024;
export const MAX_SLIDES = 200;

interface ZipEntry {
  readonly name: string;
  readonly method: number;
  readonly compressed: number;
  readonly size: number;
  readonly offset: number;
}

function listEntries(buf: Buffer): ZipEntry[] | null {
  if (buf.length < 22) return null;
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const total = buf.readUInt16LE(eocd + 10);
  const dirSize = buf.readUInt32LE(eocd + 12);
  const dirOffset = buf.readUInt32LE(eocd + 16);
  if (total > MAX_ENTRIES || dirOffset === 0xffffffff || dirOffset + dirSize > buf.length) return null;
  const entries: ZipEntry[] = [];
  let p = dirOffset;
  for (let i = 0; i < total; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(p + 10);
    const compressed = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const offset = buf.readUInt32LE(p + 42);
    if (compressed === 0xffffffff || size === 0xffffffff || offset === 0xffffffff) return null; // zip64 is not supported
    if (p + 46 + nameLen > buf.length) return null;
    entries.push({ name: buf.toString('utf8', p + 46, p + 46 + nameLen), method, compressed, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

class Zip {
  private readonly byName = new Map<string, ZipEntry>();
  private used = 0;
  constructor(
    private readonly buf: Buffer,
    entries: readonly ZipEntry[]
  ) {
    for (const e of entries) this.byName.set(e.name, e);
  }

  has(name: string): boolean {
    return this.byName.has(name);
  }

  names(): string[] {
    return [...this.byName.keys()];
  }

  /** The contents of one part, or null if it is missing, too big or damaged. */
  read(name: string, limit = MAX_ENTRY_BYTES): Buffer | null {
    const e = this.byName.get(name);
    if (!e || e.size > limit || this.used + e.size > MAX_TOTAL_BYTES) return null;
    const p = e.offset;
    if (p + 30 > this.buf.length || this.buf.readUInt32LE(p) !== 0x04034b50) return null;
    const start = p + 30 + this.buf.readUInt16LE(p + 26) + this.buf.readUInt16LE(p + 28);
    if (start + e.compressed > this.buf.length) return null;
    const data = this.buf.subarray(start, start + e.compressed);
    try {
      const out = e.method === 0 ? data : e.method === 8 ? inflateRawSync(data, { maxOutputLength: Math.min(limit, e.size) + 1024 }) : null;
      if (!out || out.length > limit) return null;
      this.used += out.length;
      return out;
    } catch {
      return null;
    }
  }

  text(name: string): string | null {
    const b = this.read(name, MAX_XML_BYTES);
    return b ? b.toString('utf8') : null;
  }
}

// ---------- reading the XML (with plain patterns, enough for the parts of a slide we need) ----------

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? (m[1] ?? null) : null;
}

function decode(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeChar(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeChar(code: number): string {
  return Number.isFinite(code) && code >= 32 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ' ';
}

/** Where a part's relationship targets point, resolved from the part's own folder. Never leaves the file. */
function resolve(baseDir: string, target: string): string | null {
  const parts = (target.startsWith('/') ? target.slice(1) : `${baseDir}/${target}`).split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (out.length === 0) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join('/');
}

function relationships(xml: string | null, baseDir: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!xml) return map;
  for (const tag of xml.match(/<Relationship\b[^>]*>/g) ?? []) {
    const id = attr(tag, 'Id');
    const target = attr(tag, 'Target');
    if (!id || !target || attr(tag, 'TargetMode') === 'External') continue;
    const path = resolve(baseDir, target);
    if (path) map.set(id, path);
  }
  return map;
}

export interface PptxPicture {
  /** The picture's path inside the file. */
  readonly path: string;
  /** How much of the slide it covers, 0 to 1. */
  readonly cover: number;
}

export interface PptxSlide {
  readonly lines: string[];
  readonly pictures: PptxPicture[];
}

const SKIP_PLACEHOLDER = /<p:ph\b[^>]*\btype="(sldNum|dt|ftr|hdr)"/;

function paragraphs(xml: string): string[] {
  const lines: string[] = [];
  for (const m of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const body = (m[1] ?? '').replace(/<a:br\b[^>]*\/>/g, '<a:t>\n</a:t>');
    let line = '';
    for (const t of body.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)) line += decode(t[1] ?? '');
    for (const part of line.split('\n')) {
      const clean = part.replace(/\s+/g, ' ').trim();
      if (clean !== '') lines.push(clean);
    }
  }
  return lines;
}

function slideArea(deck: { cx: number; cy: number }): number {
  return deck.cx > 0 && deck.cy > 0 ? deck.cx * deck.cy : 0;
}

function parseSlide(xml: string, rels: Map<string, string>, size: { cx: number; cy: number }): PptxSlide {
  const lines: string[] = [];
  const pictures: PptxPicture[] = [];
  const full = slideArea(size);
  const addPicture = (embed: string | null, area: number): void => {
    const path = embed ? rels.get(embed) : undefined;
    if (path) pictures.push({ path, cover: full > 0 ? Math.min(1, area / full) : 0 });
  };

  // A picture used as the slide's background covers all of it.
  const bg = /<p:bg\b[\s\S]*?<\/p:bg>/.exec(xml);
  if (bg) addPicture(/<a:blip\b[^>]*\br:embed="([^"]+)"/.exec(bg[0])?.[1] ?? null, full);

  for (const shape of xml.matchAll(/<p:(sp|pic|graphicFrame)\b[\s\S]*?<\/p:\1>/g)) {
    const body = shape[0];
    const blip = /<a:blip\b[^>]*\br:embed="([^"]+)"/.exec(body)?.[1] ?? null;
    if (blip) {
      const ext = /<a:ext\b[^>]*>/.exec(body)?.[0] ?? '';
      addPicture(blip, Number(attr(ext, 'cx') ?? 0) * Number(attr(ext, 'cy') ?? 0));
    }
    if (shape[1] !== 'pic' && !SKIP_PLACEHOLDER.test(body)) lines.push(...paragraphs(body));
  }
  return { lines, pictures };
}

export interface PptxDeck {
  readonly slides: PptxSlide[];
  /** Reads a picture out of the file by the path in `PptxPicture`. */
  readonly picture: (path: string) => Buffer | null;
}

export type PptxResult = { readonly ok: true; readonly deck: PptxDeck } | { readonly ok: false; readonly message: string };

export function readPptx(buf: Buffer): PptxResult {
  const entries = listEntries(buf);
  if (!entries) return { ok: false, message: 'That is not a PowerPoint (.pptx) file, or it is too large for this app.' };
  const zip = new Zip(buf, entries);
  const presentation = zip.text('ppt/presentation.xml');
  if (!presentation) return { ok: false, message: 'That file has no slides in it. It must be a .pptx file (not the older .ppt).' };

  const sizeTag = /<p:sldSz\b[^>]*>/.exec(presentation)?.[0] ?? '';
  const size = { cx: Number(attr(sizeTag, 'cx') ?? 0), cy: Number(attr(sizeTag, 'cy') ?? 0) };
  const rels = relationships(zip.text('ppt/_rels/presentation.xml.rels'), 'ppt');
  const slides: PptxSlide[] = [];
  for (const tag of presentation.match(/<p:sldId\b[^>]*>/g) ?? []) {
    if (slides.length >= MAX_SLIDES) break;
    const rid = attr(tag, 'r:id');
    const path = rid ? rels.get(rid) : undefined;
    const xml = path && path.startsWith('ppt/slides/') ? zip.text(path) : null;
    if (!path || xml === null) continue;
    const dir = path.slice(0, path.lastIndexOf('/'));
    const file = path.slice(path.lastIndexOf('/') + 1);
    slides.push(parseSlide(xml, relationships(zip.text(`${dir}/_rels/${file}.rels`), dir), size));
  }
  if (slides.length === 0) return { ok: false, message: 'No slides were found in that file.' };
  return { ok: true, deck: { slides, picture: (p) => (zip.has(p) ? zip.read(p, 30 * 1024 * 1024) : null) } };
}
