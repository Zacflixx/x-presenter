interface Shortcut {
  readonly keys: readonly string[];
  readonly action: string;
  /** Short wording for the bottom strip. Shortcuts without it only appear in the help panel. */
  readonly short?: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: ['Space', '→', 'PgDn'], action: 'Next slide', short: 'Next' },
  { keys: ['←', 'PgUp'], action: 'Previous slide', short: 'Previous' },
  { keys: ['B'], action: 'Blank the screen (black)', short: 'Blank' },
  { keys: ['L'], action: 'Show the logo / welcome slide', short: 'Logo' },
  { keys: ['C', 'Esc'], action: 'Clear the text, keep the background', short: 'Clear' },
  { keys: ['1–9'], action: 'Jump to section 1 to 9 of this song', short: 'Jump to section' },
  { keys: ['Ctrl', 'K'], action: 'Search songs to add', short: 'Search' },
  { keys: ['F1'], action: 'Live: show the selected slide' },
  { keys: ['F2'], action: 'Blank on or off' },
  { keys: ['F3'], action: 'Logo on or off' },
  { keys: ['F4'], action: 'Clear on or off' },
  { keys: ['?'], action: 'Show this list' }
];

interface KeyStripProps {
  readonly onHelp: () => void;
}

export function KeyStrip({ onHelp }: KeyStripProps): React.JSX.Element {
  return (
    <footer className="keystrip" aria-label="Keyboard shortcuts">
      {SHORTCUTS.filter((s) => s.short !== undefined).map((s) => (
        <span key={s.action} className="key-hint">
          {s.keys.slice(0, 2).map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
          <span>{s.short}</span>
        </span>
      ))}
      <span className="spacer" />
      <button type="button" className="ghost" onClick={onHelp}>
        <kbd>?</kbd> All shortcuts
      </button>
    </footer>
  );
}
