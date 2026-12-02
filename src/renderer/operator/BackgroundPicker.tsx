import { useMemo } from 'react';
import { AA, DEFAULT_BACKGROUND, formatContrast, styleFor } from '../../core/style';
import type { Background, LyricsView } from '../../core/types';
import { ScaledStage } from '../shared/Stage';

interface BackgroundPickerProps {
  /** The chosen background, or null to inherit. */
  readonly value: Background | null;
  readonly onChange: (background: Background | null) => void;
  /** Wording of the "inherit" choice, or null if there is nothing to inherit from. */
  readonly inheritLabel: string | null;
  /** Used for the preview while inheriting. */
  readonly inheritedFrom: Background;
}

type Mode = 'inherit' | 'color' | 'gradient' | 'image' | 'video';

const SAMPLE: Omit<LyricsView, 'style'> = {
  songTitle: 'Sample',
  sectionLabel: 'Verse 1',
  sectionKind: 'verse',
  lines: ['Amazing grace, how sweet the sound,', 'That saved a wretch like me'],
  chords: null,
  image: null,
  slideNumber: 1,
  slideCount: 1,
  songSlideNumber: 1,
  songSlideCount: 1
};

const DIRECTIONS: ReadonlyArray<{ angle: number; label: string }> = [
  { angle: 180, label: 'Top to bottom' },
  { angle: 90, label: 'Left to right' },
  { angle: 135, label: 'Diagonal' },
  { angle: 0, label: 'Bottom to top' }
];

function modeOf(value: Background | null): Mode {
  return value === null ? 'inherit' : value.kind;
}

export function BackgroundPicker({ value, onChange, inheritLabel, inheritedFrom }: BackgroundPickerProps): React.JSX.Element {
  const mode = modeOf(value);
  const effective = value ?? inheritedFrom;
  const style = useMemo(() => styleFor(effective), [effective]);
  const view = useMemo(() => ({ kind: 'lyrics' as const, message: null, prop: null, ...SAMPLE, style }), [style]);

  const choose = (next: Mode): void => {
    if (next === mode) return;
    if (next === 'inherit') onChange(null);
    else if (next === 'color') onChange({ kind: 'color', color: '#14234a' });
    else if (next === 'gradient') onChange(DEFAULT_BACKGROUND);
    else if (next === 'video') void pickVideo();
    else void pickImage();
  };

  const pickVideo = async (): Promise<void> => {
    const ref = await window.xp.pickVideo();
    if (ref) onChange({ kind: 'video', file: ref.file, poster: ref.poster ?? null, maxLuminance: ref.maxLuminance });
  };

  const pickImage = async (): Promise<void> => {
    const ref = await window.xp.pickImage();
    if (ref) onChange({ kind: 'image', file: ref.file, maxLuminance: ref.maxLuminance });
  };

  const modes: ReadonlyArray<{ id: Mode; label: string }> = [
    ...(inheritLabel === null ? [] : [{ id: 'inherit' as const, label: inheritLabel }]),
    { id: 'color', label: 'Solid colour' },
    { id: 'gradient', label: 'Gradient' },
    { id: 'image', label: 'Picture' },
    { id: 'video', label: 'Loop (video)' }
  ];

  return (
    <div className="bg-picker">
      <div className="radios" role="radiogroup" aria-label="Background type">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            className={mode === m.id ? 'radio on' : 'radio'}
            onClick={() => choose(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      {value?.kind === 'color' ? (
        <label className="row">
          <span>Colour</span>
          <input type="color" value={value.color} onChange={(e) => onChange({ kind: 'color', color: e.target.value })} aria-label="Background colour" />
        </label>
      ) : null}

      {value?.kind === 'gradient' ? (
        <div className="row wrap">
          <label className="row">
            <span>From</span>
            <input type="color" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} aria-label="Gradient start colour" />
          </label>
          <label className="row">
            <span>To</span>
            <input type="color" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} aria-label="Gradient end colour" />
          </label>
          <label className="row">
            <span>Direction</span>
            <select value={value.angle} onChange={(e) => onChange({ ...value, angle: Number(e.target.value) })}>
              {DIRECTIONS.map((d) => (
                <option key={d.angle} value={d.angle}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {value?.kind === 'image' ? (
        <div className="row">
          <button type="button" onClick={() => void pickImage()}>
            Choose a different picture
          </button>
          <span className="muted2">Picture saved inside the app.</span>
        </div>
      ) : null}

      {value?.kind === 'video' ? (
        <div className="row">
          <button type="button" onClick={() => void pickVideo()}>
            Choose a different video
          </button>
          <span className="muted2">The preview shows one frame. The video plays on the projector and repeats.</span>
        </div>
      ) : null}

      <div className="bg-preview" aria-label="Preview">
        <ScaledStage view={view} />
      </div>
      <p className="muted2" role="status">
        Text contrast {formatContrast(style.contrast)}{' '}
        {style.contrast >= AA ? '(passes WCAG AA).' : '(too low).'}
        {style.overlay > 0 ? ` A dark layer (${Math.round(style.overlay * 100)}%) is added automatically so the words stay readable.` : ''}
        {style.textColor !== '#ffffff' ? ' Text switches to dark on this light background.' : ''}
      </p>
    </div>
  );
}
