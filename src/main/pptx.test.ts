import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readPptx } from './pptx';
import type { PptxDeck } from './pptx';
import { slidesFromPptx } from './pptxImport';

/** Builds a small zip in memory (the way a .pptx is stored), so the reader can be tested with invented slides. */
function makeZip(files: Record<string, string | Buffer>, options: { claimSize?: number; stored?: boolean } = {}): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    const method = options.stored ? 0 : 8;
    const packed = options.stored ? data : deflateRawSync(data);
    const nameBuf = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, packed);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(options.claimSize ?? data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBuf);
    offset += 30 + nameBuf.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

const text = (s: string): string => `<a:p><a:r><a:t>${s}</a:t></a:r></a:p>`;
const shape = (body: string, ph = ''): string => `<p:sp><p:nvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:txBody>${body}</p:txBody></p:sp>`;
const pic = (embed: string, cx: number, cy: number): string =>
  `<p:pic><p:blipFill><a:blip r:embed="${embed}"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm></p:spPr></p:pic>`;
const slideXml = (inner: string, extra = ''): string => `<p:sld><p:cSld>${extra}<p:spTree>${inner}</p:spTree></p:cSld></p:sld>`;
const rels = (items: Record<string, string>): string =>
  `<Relationships>${Object.entries(items)
    .map(([id, target]) => `<Relationship Id="${id}" Type="x" Target="${target}"/>`)
    .join('')}</Relationships>`;

const PNG = Buffer.from('not really a picture, but the reader only passes the bytes on');

function deckFiles(): Record<string, string | Buffer> {
  return {
    'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/><p:sldId id="259" r:id="rId5"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>',
    'ppt/_rels/presentation.xml.rels': rels({ rId2: 'slides/slide1.xml', rId3: 'slides/slide2.xml', rId4: 'slides/slide3.xml', rId5: 'slides/slide4.xml' }),
    // 1: a title and points, a footer to ignore, and a small logo to ignore.
    'ppt/slides/slide1.xml': slideXml(
      shape(text('Welcome &amp; Notices') ) +
        shape(text('Tea after the service') + '<a:p><a:r><a:t>Bring a friend</a:t></a:r><a:br/><a:r><a:t>and a plate</a:t></a:r></a:p>') +
        shape(text('Page 1'), '<p:ph type="sldNum"/>') +
        pic('rId9', 300000, 300000)
    ),
    'ppt/slides/_rels/slide1.xml.rels': rels({ rId9: '../media/logo.png' }),
    // 2: a picture that covers the whole slide, with words baked into it.
    'ppt/slides/slide2.xml': slideXml(pic('rId1', 9144000, 5143500) + shape(text('Words that are also in the picture'))),
    'ppt/slides/_rels/slide2.xml.rels': rels({ rId1: '../media/full.png' }),
    // 3: a big picture above words.
    'ppt/slides/slide3.xml': slideXml(shape(text('Our new building')) + pic('rId1', 4572000, 2571750)),
    'ppt/slides/_rels/slide3.xml.rels': rels({ rId1: '../media/building.png' }),
    // 4: nothing to show.
    'ppt/slides/slide4.xml': slideXml(shape('<a:p></a:p>')),
    'ppt/media/logo.png': PNG,
    'ppt/media/full.png': PNG,
    'ppt/media/building.png': PNG
  };
}

describe('readPptx', () => {
  it('reads the slides in order, with their words and pictures', () => {
    const r = readPptx(makeZip(deckFiles()));
    if (!r.ok) throw new Error(r.message);
    expect(r.deck.slides).toHaveLength(4);
    expect(r.deck.slides[0]?.lines).toEqual(['Welcome & Notices', 'Tea after the service', 'Bring a friend', 'and a plate']);
    expect(r.deck.slides[0]?.pictures).toEqual([{ path: 'ppt/media/logo.png', cover: expect.closeTo(0.0019, 3) }]);
    expect(r.deck.slides[1]?.pictures[0]).toMatchObject({ path: 'ppt/media/full.png', cover: 1 });
    expect(r.deck.slides[2]?.pictures[0]?.cover).toBeCloseTo(0.25, 2);
    expect(r.deck.picture('ppt/media/full.png')?.toString()).toBe(PNG.toString());
    expect(r.deck.picture('ppt/media/missing.png')).toBeNull();
  });

  it('also reads a file stored without compression', () => {
    const r = readPptx(makeZip(deckFiles(), { stored: true }));
    expect(r.ok && r.deck.slides.length).toBe(4);
  });

  it('refuses files that are not a pptx, damaged, or empty', () => {
    expect(readPptx(Buffer.from('hello'))).toMatchObject({ ok: false });
    expect(readPptx(Buffer.alloc(0))).toMatchObject({ ok: false });
    const good = makeZip(deckFiles());
    expect(readPptx(good.subarray(0, good.length - 40))).toMatchObject({ ok: false });
    expect(readPptx(makeZip({ 'other.txt': 'x' }))).toMatchObject({ ok: false, message: expect.stringMatching(/no slides/) });
    expect(readPptx(makeZip({ 'ppt/presentation.xml': '<p:presentation/>', 'ppt/_rels/presentation.xml.rels': rels({}) }))).toMatchObject({ ok: false, message: expect.stringMatching(/No slides/) });
  });

  it('never follows a path out of the file', () => {
    const files = deckFiles();
    files['ppt/_rels/presentation.xml.rels'] = rels({ rId2: '../../../etc/passwd', rId3: 'slides/slide2.xml', rId4: '/ppt/slides/slide3.xml', rId5: 'http://evil.example/x' });
    const r = readPptx(makeZip(files));
    if (!r.ok) throw new Error(r.message);
    expect(r.deck.slides).toHaveLength(2);
  });

  it('is not fooled by a part that claims to be small but inflates enormous', () => {
    const files = deckFiles();
    files['ppt/slides/slide1.xml'] = '0'.repeat(20 * 1024 * 1024);
    const r = readPptx(makeZip(files, { claimSize: 100 }));
    // The oversized part is dropped; the rest of the deck is still read.
    if (!r.ok) throw new Error(r.message);
    expect(r.deck.slides.length).toBe(3);
  });
});

describe('slidesFromPptx', () => {
  const read = (): PptxDeck => {
    const r = readPptx(makeZip(deckFiles()));
    if (!r.ok) throw new Error(r.message);
    return r.deck;
  };

  it('makes full-screen picture slides, words with a big picture, and words alone, and skips empty slides', () => {
    const saved: string[] = [];
    const out = slidesFromPptx(read(), () => {
      const name = `pic-${saved.length + 1}`;
      saved.push(name);
      return name;
    });
    expect(out.slides).toEqual([
      { lines: ['Welcome & Notices', 'Tea after the service', 'Bring a friend', 'and a plate'], image: null, fill: false },
      { lines: [], image: 'pic-1', fill: true },
      { lines: ['Our new building'], image: 'pic-2', fill: false }
    ]);
    expect(out.empty).toBe(1);
    expect(out.pictureProblems).toBe(0);
  });

  it('falls back to the words when a picture cannot be used', () => {
    const out = slidesFromPptx(read(), () => null);
    expect(out.slides).toEqual([
      { lines: ['Welcome & Notices', 'Tea after the service', 'Bring a friend', 'and a plate'], image: null, fill: false },
      { lines: ['Words that are also in the picture'], image: null, fill: false },
      { lines: ['Our new building'], image: null, fill: false }
    ]);
    expect(out.empty).toBe(1);
    expect(out.pictureProblems).toBe(2);
  });
});
