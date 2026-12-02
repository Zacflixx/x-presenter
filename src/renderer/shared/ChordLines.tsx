import type { ChordMark } from '../../core/types';

interface ChordLinesProps {
  readonly lines: readonly string[];
  readonly chords: readonly (readonly ChordMark[])[];
}

/** One lyric line with its chord names written above the words they belong to. */
function ChordLine({ text, marks }: { text: string; marks: readonly ChordMark[] }): React.JSX.Element {
  if (marks.length === 0) return <div className="chord-line">{text}</div>;
  const sorted = [...marks].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  const lead = first && first.at > 0 ? text.slice(0, first.at) : '';
  return (
    <div className="chord-line">
      {lead !== '' ? <span className="cseg"><span className="cname">{' '}</span><span className="ctext">{lead}</span></span> : null}
      {sorted.map((mark, i) => {
        const end = sorted[i + 1]?.at ?? text.length;
        return (
          <span key={`${mark.at}-${i}`} className="cseg">
            <span className="cname">{mark.name}</span>
            <span className="ctext">{text.slice(mark.at, end) || ' '}</span>
          </span>
        );
      })}
    </div>
  );
}

/** Lyrics with chords above them, for the stage display. */
export function ChordLines({ lines, chords }: ChordLinesProps): React.JSX.Element {
  return (
    <div className="chord-block">
      {lines.map((text, i) => (
        <ChordLine key={i} text={text} marks={chords[i] ?? []} />
      ))}
    </div>
  );
}

/** A short text that changes whenever the lines or chords do, so auto-fit runs again. */
export function chordKey(lines: readonly string[], chords: readonly (readonly ChordMark[])[]): string {
  return lines.map((l, i) => `${l}|${(chords[i] ?? []).map((c) => `${c.at}${c.name}`).join(',')}`).join('\n');
}
