// Test data only: public domain or invented text. Never real copyrighted lyrics.
import { parseSong } from './parser';
import type { Song, SongLookup } from './types';

export const AMAZING_GRACE_PLAIN = `Verse 1
Amazing grace, how sweet the sound,
That saved a wretch like me;
I once was lost, but now am found,
Was blind, but now I see.

Verse 2
'Twas grace that taught my heart to fear,
And grace my fears relieved;
How precious did that grace appear
The hour I first believed.
`;

export const BE_THOU_MY_VISION_CHORDPRO = `{title: Be Thou My Vision}
{key: D}
{start_of_verse: Verse 1}
Be [D]Thou my [G]Vision, O [D]Lord of my [Bm]heart;
Naught [D]be all else to [A]me, save that [D]Thou art;
{end_of_verse}
{start_of_chorus}
Thou my best [G]Thought, by [D]day or by [A]night,
Waking or [D]sleeping, Thy [G]presence my [A]light.
{end_of_chorus}
{start_of_verse}
Be Thou my Wisdom, and Thou my true Word;
I ever with Thee, and Thou with me, Lord;
{end_of_verse}
{chorus}
`;

export function makeSong(id: string, source: string, title?: string): Song {
  const parsed = parseSong(source, title === undefined ? {} : { title });
  return {
    id,
    title: parsed.title,
    author: parsed.author,
    key: parsed.key,
    source,
    sections: parsed.sections
  };
}

export function lookupOf(...songs: Song[]): SongLookup {
  const map = new Map(songs.map((s) => [s.id, s]));
  return (item) => (item.kind === 'song' ? map.get(item.songId) : undefined);
}

