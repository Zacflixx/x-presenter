import type { AppSnapshot } from '../../core/types';

interface Shortcut {
  readonly keys: readonly string[];
  readonly action: string;
  /** Short wording for the bottom bar. Shortcuts without it only appear in the help panel. */
  readonly short?: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: ['Space', '→', 'PgDn'], action: 'Next slide', short: 'Next' },
  { keys: ['←', 'PgUp'], action: 'Previous slide', short: 'Previous' },
  { keys: ['B'], action: 'Blank the screen (black)', short: 'Blank' },
  { keys: ['L'], action: 'Show the logo / welcome slide', short: 'Logo' },
  { keys: ['S'], action: 'Show or hide the shared screen or window (opens the Share tab if nothing is shared yet)' },
  { keys: ['C', 'Esc', 'F2'], action: 'Clear Slide: hide the text, keep the background (press again to bring it back)', short: 'Clear' },
  { keys: ['F1'], action: 'Clear All: take off the text, the prop, the quick message and the music (the background stays)' },
  { keys: ['1–9'], action: 'Jump to section 1 to 9 of this item', short: 'Jump to section' },
  { keys: ['Ctrl', 'K'], action: 'Search songs', short: 'Search' },
  { keys: ['F4'], action: 'Hide the prop (name bar or logo) that is on screen' },
  { keys: ['F5'], action: 'Fade out and stop the background music' },
  { keys: ['Ctrl', 'Z'], action: 'Undo a song or setlist edit' },
  { keys: ['Ctrl', 'Y'], action: 'Redo' },
  { keys: ['Ctrl', 'E'], action: 'Edit the current item' },
  { keys: ['Alt', '↑ ↓'], action: 'Move the focused playlist item up or down' },
  { keys: ['Alt', '← →'], action: 'Move the focused slide earlier or later in this song (this service only)' },
  { keys: ['Delete'], action: 'Remove the focused playlist item' },
  { keys: ['Double-click'], action: 'On a song slide: edit its words in place. Enter or clicking away saves it into the song in the library (every service uses it), Shift + Enter adds a line, Esc cancels.' },
  { keys: ['Right-click'], action: 'On a slide, playlist item or song: go live, edit, duplicate, move, remove. (Shift + F10 or the menu key opens it from the keyboard.)' },
  { keys: ['Drag the bars'], action: 'Resize the Browser, the right panel and the media bin. Double-click a bar to reset it.' },
  { keys: ['F11', 'Esc Esc', 'Right-click'], action: 'On the projector or stage window: leave full-screen (or go back in) so you can reach the desktop' },
  { keys: ['F12'], action: 'Show this list' }
];

interface StatusBarProps {
  readonly snapshot: AppSnapshot;
  readonly onHelp: () => void;
}

/** The bar along the bottom: where you are, and the main keys. */
export function StatusBar({ snapshot, onHelp }: StatusBarProps): React.JSX.Element {
  const song = snapshot.operator.song;
  const current = snapshot.operator.current;
  return (
    <footer className="statusbar" aria-label="Status and keyboard shortcuts">
      <span className="where">
        {song
          ? `${song.title}${current ? ` · Slide ${current.songSlideNumber} of ${current.songSlideCount}` : ''}${song.key ? ` · Key ${song.key}` : ''}`
          : 'No item selected'}
      </span>
      <span className="spacer" />
      {SHORTCUTS.filter((s) => s.short !== undefined).map((s) => (
        <span key={s.action} className="key-hint">
          {s.keys.slice(0, 2).map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
          <span>{s.short}</span>
        </span>
      ))}
      <button type="button" className="linkish" onClick={onHelp}>
        <kbd>F12</kbd> All shortcuts
      </button>
    </footer>
  );
}
