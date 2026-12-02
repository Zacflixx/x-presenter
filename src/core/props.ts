import type { Prop, PropPosition } from './types';

export const POSITIONS: readonly PropPosition[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'centre'];
export const MAX_PROPS = 30;

export const SAMPLE_PROPS: readonly Prop[] = [
  { id: 'p-speaker', kind: 'text', name: 'Speaker name', title: 'Name of speaker', subtitle: 'Welcome to church', image: null, position: 'bottom-left', size: 40 }
];

function clampSize(value: number): number {
  return Number.isFinite(value) ? Math.min(60, Math.max(5, Math.round(value))) : 30;
}

/**
 * Tidies a prop typed in the editor: trims and limits the words, checks the position, and keeps the size sensible.
 * `isPicture` says whether a file name is a picture in the media folder. Returns null if it cannot be used.
 */
export function cleanProp(input: Prop, id: string, isPicture: (name: string) => boolean): Prop | null {
  if (input.kind !== 'text' && input.kind !== 'logo') return null;
  const position = POSITIONS.includes(input.position) ? input.position : 'bottom-left';
  const image = input.image !== null && isPicture(input.image) ? input.image : null;
  const title = input.title.trim().slice(0, 120);
  const subtitle = input.subtitle.trim().slice(0, 120);
  if (input.kind === 'logo' && image === null) return null;
  if (input.kind === 'text' && title === '' && subtitle === '') return null;
  return {
    id,
    kind: input.kind,
    name: input.name.trim().slice(0, 60) || (input.kind === 'logo' ? 'Logo' : title || 'Lower third'),
    title: input.kind === 'text' ? title : '',
    subtitle: input.kind === 'text' ? subtitle : '',
    image: input.kind === 'logo' ? image : null,
    position,
    size: clampSize(input.size)
  };
}