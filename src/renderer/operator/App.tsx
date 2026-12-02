import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot } from '../../core/types';
import { LibraryDialog, ShortcutsDialog } from './Dialogs';
import { KeyStrip } from './KeyStrip';
import { OutputPanel } from './OutputPanel';
import { ServicePanel } from './ServicePanel';
import { SlideGrid } from './SlideGrid';
import { SongEditor } from './SongEditor';
import { TopBar } from './TopBar';

interface EditorState {
  readonly id: string | null;
  readonly title: string;
  readonly source: string;
}

function useSnapshot(): AppSnapshot | null {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  useEffect(() => {
    let cancelled = false;
    void window.xp.getSnapshot().then((s) => {
      if (!cancelled) setSnapshot(s);
    });
    const off = window.xp.onSnapshot(setSnapshot);
    return () => {
      cancelled = true;
      off();
    };
  }, []);
  return snapshot;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
}

export function App(): React.JSX.Element {
  const snapshot = useSnapshot();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const snapshotRef = useRef<AppSnapshot | null>(null);
  const dialogOpen = editor !== null || libraryOpen || shortcutsOpen;

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const dispatch = useCallback((action: AppAction) => window.xp.dispatch(action), []);

  const openEditor = useCallback((id: string | null) => {
    if (id === null) {
      setEditor({ id: null, title: '', source: '' });
      return;
    }
    void window.xp.getSong(id).then((song) => {
      if (song) setEditor({ id: song.id, title: song.title, source: song.source });
    });
  }, []);

  // Keyboard control for the operator. Typing in a field, or having a dialog open, turns it off.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'k') {
        if (dialogOpen) return;
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (dialogOpen || isTypingTarget(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
      const onButton = e.target instanceof HTMLElement && e.target.tagName === 'BUTTON';
      const snap = snapshotRef.current;

      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          dispatch({ type: 'next' });
          return;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          dispatch({ type: 'prev' });
          return;
        case ' ':
          if (!onButton) {
            e.preventDefault();
            dispatch({ type: 'next' });
          }
          return;
        case 'b':
        case 'B':
        case 'F2':
          e.preventDefault();
          dispatch({ type: 'blank' });
          return;
        case 'l':
        case 'L':
        case 'F3':
          e.preventDefault();
          dispatch({ type: 'logo' });
          return;
        case 'c':
        case 'C':
        case 'F4':
          e.preventDefault();
          dispatch({ type: 'clear' });
          return;
        case 'F1':
          e.preventDefault();
          dispatch({ type: 'live' });
          return;
        case 'Escape':
          // Escape always clears the text, but never toggles it back on.
          if (snap && snap.operator.mode !== 'clear') dispatch({ type: 'clear' });
          return;
        case '?':
          setShortcutsOpen(true);
          return;
        default:
          break;
      }

      if (/^[1-9]$/.test(e.key) && snap?.operator.song) {
        const sectionIndex = Number(e.key) - 1;
        if (snap.operator.song.sections[sectionIndex]) {
          e.preventDefault();
          dispatch({ type: 'jump', itemIndex: snap.operator.song.itemIndex, sectionIndex });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, dialogOpen]);

  if (!snapshot) return <p className="loading">Loading...</p>;

  return (
    <div className="app">
      <TopBar snapshot={snapshot} dispatch={dispatch} />
      <main className="main">
        <ServicePanel snapshot={snapshot} dispatch={dispatch} searchRef={searchRef} onOpenLibrary={() => setLibraryOpen(true)} />
        <SlideGrid view={snapshot.operator} dispatch={dispatch} />
        <OutputPanel view={snapshot.operator} dispatch={dispatch} />
      </main>
      <KeyStrip onHelp={() => setShortcutsOpen(true)} />

      {libraryOpen ? (
        <LibraryDialog
          songs={snapshot.songs}
          dispatch={dispatch}
          onClose={() => setLibraryOpen(false)}
          onNew={() => openEditor(null)}
          onEdit={(id) => openEditor(id)}
        />
      ) : null}
      {shortcutsOpen ? <ShortcutsDialog onClose={() => setShortcutsOpen(false)} /> : null}
      {editor ? (
        <SongEditor
          initial={editor}
          onCancel={() => setEditor(null)}
          onSave={(id, title, source) => {
            dispatch({ type: 'song/save', id, title, source });
            setEditor(null);
          }}
        />
      ) : null}
    </div>
  );
}
