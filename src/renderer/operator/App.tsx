import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppAction, MenuCommand } from '../../core/ipc';
import type { AppSnapshot, Background, ItemDraft, Prop } from '../../core/types';
import { AppearanceDialog } from './AppearanceDialog';
import { LibraryDialog, ShortcutsDialog } from './Dialogs';
import { ItemEditor } from './ItemEditor';
import { LicenceDialog } from './LicenceDialog';
import type { ItemEditorTarget } from './ItemEditor';
import { BrowserPanel } from './BrowserPanel';
import { MediaBin } from './MediaBin';
import type { BinTab } from './MediaBin';
import { MessagesDialog } from './MessagesDialog';
import { PropEditor } from './PropEditor';
import { ReflowDialog } from './ReflowDialog';
import { ScriptureDialog } from './ScriptureDialog';
import { XaltDialog } from './XaltDialog';
import { RightPanel } from './RightPanel';
import { ServicesDialog } from './ServicesDialog';
import { SlideGrid } from './SlideGrid';
import { SongEditor } from './SongEditor';
import { StatusBar } from './StatusBar';
import { Splitter, usePersistedNumber } from '../shared/layout';
import { Toolbar } from './Toolbar';
import { isPartKey, nextPartWithKey } from '../../core/partKeys';

interface EditorState {
  readonly id: string | null;
  readonly title: string;
  readonly source: string;
  readonly background: Background | null;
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

const NEW_DRAFTS: Partial<Record<MenuCommand, ItemDraft>> = {
  'add-notice': { kind: 'notice', title: '', body: '' },
  'add-reading': { kind: 'reading', reference: '', text: '' },
  'add-welcome': { kind: 'welcome' },
  'add-closing': { kind: 'closing', text: '' },
  'add-countdown': { kind: 'countdown', title: 'Service begins shortly', minutes: 5 }
};

export function App(): React.JSX.Element {
  const snapshot = useSnapshot();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [reflowSongId, setReflowSongId] = useState<string | null>(null);
  const [scriptureOpen, setScriptureOpen] = useState(false);
  const [xaltOpen, setXaltOpen] = useState(false);
  const [licenceOpen, setLicenceOpen] = useState(false);
  /** The prop being edited: a prop, 'new', or nothing. */
  const [propEditing, setPropEditing] = useState<Prop | 'new' | null>(null);
  const [itemEditor, setItemEditor] = useState<ItemEditorTarget | null>(null);
  const [binTab, setBinTab] = useState<BinTab>('backgrounds');
  const [leftWidth, setLeftWidth, resetLeft] = usePersistedNumber('left-w', 236, 150, 520);
  const [rightWidth, setRightWidth, resetRight] = usePersistedNumber('right-w', 364, 240, 700);
  const [binHeight, setBinHeight, resetBin] = usePersistedNumber('bin-h', 140, 70, 600);
  const searchRef = useRef<HTMLInputElement>(null);
  const binRef = useRef<HTMLDivElement>(null);
  const snapshotRef = useRef<AppSnapshot | null>(null);
  const dialogOpen = licenceOpen || propEditing !== null || scriptureOpen || xaltOpen || reflowSongId !== null || editor !== null || libraryOpen || shortcutsOpen || servicesOpen || appearanceOpen || messagesOpen || itemEditor !== null;
  const dialogOpenRef = useRef(false);

  useEffect(() => {
    snapshotRef.current = snapshot;
    dialogOpenRef.current = dialogOpen;
  }, [snapshot, dialogOpen]);

  const dispatch = useCallback((action: AppAction) => window.xp.dispatch(action), []);

  const openEditor = useCallback((id: string | null) => {
    if (id === null) {
      setEditor({ id: null, title: '', source: '', background: null });
      return;
    }
    void window.xp.getSong(id).then((song) => {
      if (song) setEditor({ id: song.id, title: song.title, source: song.source, background: song.background });
    });
  }, []);

  const editItem = useCallback((itemId: string) => {
    void window.xp.getItem(itemId).then((item) => {
      if (item) setItemEditor({ mode: 'edit', item });
    });
  }, []);

  /** Edit the item that is selected: a song opens the song editor, anything else its own editor. */
  const editCurrent = useCallback(() => {
    const song = snapshotRef.current?.operator.song;
    if (!song) return;
    const outline = snapshotRef.current?.operator.outline.find((o) => o.itemId === song.itemId);
    if (outline?.songId) openEditor(outline.songId);
    else editItem(song.itemId);
  }, [openEditor, editItem]);

  /** Shows the Share tab so a screen or window can be chosen. */
  const chooseShare = useCallback(() => {
    setBinTab('share');
  }, []);

  /** Reflow works on the song of the selected item. */
  const reflowCurrent = useCallback(() => {
    const song = snapshotRef.current?.operator.song;
    const outline = snapshotRef.current?.operator.outline.find((o) => o.itemId === song?.itemId);
    if (outline?.songId) setReflowSongId(outline.songId);
  }, []);

  // Commands from the native menu bar.
  useEffect(() => {
    return window.xp.onMenu((command) => {
      switch (command) {
        case 'new-song':
          openEditor(null);
          break;
        case 'import-songs':
          void window.xp.importFiles();
          break;
        case 'import-slides':
          void window.xp.importSlides();
          break;
        case 'open-library':
          setLibraryOpen(true);
          break;
        case 'open-services':
          setServicesOpen(true);
          break;
        case 'open-appearance':
          setAppearanceOpen(true);
          break;
        case 'open-messages':
          setMessagesOpen(true);
          break;
        case 'edit-current':
          editCurrent();
          break;
        case 'reflow':
          reflowCurrent();
          break;
        case 'import-xalt':
          setXaltOpen(true);
          break;
        case 'open-licence':
          setLicenceOpen(true);
          break;
        case 'add-scripture':
          setScriptureOpen(true);
          break;
        case 'shortcuts':
          setShortcutsOpen(true);
          break;
        case 'focus-search':
          searchRef.current?.focus();
          searchRef.current?.select();
          break;
        default: {
          const draft = NEW_DRAFTS[command];
          if (draft) setItemEditor({ mode: 'add', draft });
        }
      }
    });
  }, [openEditor, editCurrent, reflowCurrent]);

  // Keyboard control for the operator. Typing in a field, or having a dialog open, turns it off.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (dialogOpenRef.current) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey && !e.altKey && !e.metaKey && !isTypingTarget(e.target)) {
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          dispatch({ type: 'history/undo' });
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          dispatch({ type: 'history/redo' });
          return;
        }
        if (key === 'e') {
          e.preventDefault();
          editCurrent();
          return;
        }
      }
      if (e.ctrlKey && !e.altKey && !e.metaKey && key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (isTypingTarget(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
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
          e.preventDefault();
          dispatch({ type: 'blank' });
          return;
        case 'l':
        case 'L':
          e.preventDefault();
          dispatch({ type: 'logo' });
          return;
        case 's':
        case 'S':
          e.preventDefault();
          if (snap?.share) dispatch({ type: 'share/toggle' });
          else setBinTab('share');
          return;
        case 'F1':
          e.preventDefault();
          dispatch({ type: 'clearAll' });
          return;
        case 'c':
        case 'C':
        case 'F2':
          e.preventDefault();
          dispatch({ type: 'clear' });
          return;
        case 'F4':
          e.preventDefault();
          dispatch({ type: 'prop/show', id: null });
          return;
        case 'F5':
          e.preventDefault();
          dispatch({ type: 'audio/stop' });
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

      // A part letter (V, H, P, R, T, I, O, N) jumps to the next part of that kind in the song on screen.
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && isPartKey(e.key.toUpperCase()) && snap?.operator.song) {
        const song = snap.operator.song;
        const current = song.sections.find((s) => s.active)?.index ?? -1;
        const sectionIndex = nextPartWithKey(song.sections, current, e.key.toUpperCase());
        if (sectionIndex !== null) {
          e.preventDefault();
          dispatch({ type: 'jump', itemIndex: song.itemIndex, sectionIndex });
        }
        return;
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
  }, [dispatch, editCurrent]);

  if (!snapshot) return <p className="loading">Loading...</p>;

  const addItem = (draft: ItemDraft): void => setItemEditor({ mode: 'add', draft });

  return (
    <div className="app" style={{ '--left-w': `${leftWidth}px`, '--right-w': `${rightWidth}px`, '--bin-h': `${binHeight}px` } as React.CSSProperties}>
      <Toolbar snapshot={snapshot} dispatch={dispatch} onEdit={editCurrent} onReflow={reflowCurrent} onChooseShare={chooseShare} />
      {snapshot.notice ? (
        <div className="toast" role="alert">
          {snapshot.notice}
        </div>
      ) : null}
      <main className="main">
        <BrowserPanel
          snapshot={snapshot}
          dispatch={dispatch}
          searchRef={searchRef}
          onAddItem={addItem}
          onOpenScripture={() => setScriptureOpen(true)}
          onOpenXalt={() => setXaltOpen(true)}
          onEditSong={openEditor}
          onEditItem={editItem}
          onOpenLibrary={() => setLibraryOpen(true)}
          onOpenServices={() => setServicesOpen(true)}
          onShowBackgrounds={() => {
            setBinTab('backgrounds');
            binRef.current?.scrollIntoView({ block: 'nearest' });
          }}
        />
        <Splitter orientation="vertical" label="Resize the Browser" value={leftWidth} direction={1} onChange={setLeftWidth} onReset={resetLeft} />
        <SlideGrid view={snapshot.operator} dispatch={dispatch} onEdit={editCurrent} onEditItem={editItem} onReflow={reflowCurrent} />
        <Splitter orientation="vertical" label="Resize the right panel" value={rightWidth} direction={-1} onChange={setRightWidth} onReset={resetRight} />
        <RightPanel
          snapshot={snapshot}
          dispatch={dispatch}
          onEditMessages={() => setMessagesOpen(true)}
          onAddCountdown={() => addItem({ kind: 'countdown', title: 'Service begins shortly', minutes: 5 })}
        />
      </main>
      <Splitter orientation="horizontal" label="Resize the media bin" value={binHeight} direction={-1} onChange={setBinHeight} onReset={resetBin} />
      <div ref={binRef} className="bin-wrap">
        <MediaBin snapshot={snapshot} dispatch={dispatch} tab={binTab} onTab={setBinTab} onEditProp={(p) => setPropEditing(p ?? 'new')} />
      </div>
      <StatusBar snapshot={snapshot} onHelp={() => setShortcutsOpen(true)} />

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
      {servicesOpen ? (
        <ServicesDialog
          services={snapshot.services}
          currentId={snapshot.currentServiceId}
          dispatch={dispatch}
          onClose={() => setServicesOpen(false)}
        />
      ) : null}
      {appearanceOpen ? (
        <AppearanceDialog settings={snapshot.settings} dispatch={dispatch} onClose={() => setAppearanceOpen(false)} />
      ) : null}
      {propEditing !== null ? (
        <PropEditor prop={propEditing === 'new' ? null : propEditing} settings={snapshot.settings} dispatch={dispatch} onClose={() => setPropEditing(null)} />
      ) : null}
      {scriptureOpen ? <ScriptureDialog translation={snapshot.settings.bibleTranslation} dispatch={dispatch} onClose={() => setScriptureOpen(false)} /> : null}
      {licenceOpen ? <LicenceDialog showCredit={snapshot.settings.showCredit} dispatch={dispatch} onClose={() => setLicenceOpen(false)} /> : null}
      {xaltOpen ? <XaltDialog snapshot={snapshot} dispatch={dispatch} onClose={() => setXaltOpen(false)} /> : null}
      {reflowSongId ? <ReflowDialog songId={reflowSongId} dispatch={dispatch} onClose={() => setReflowSongId(null)} /> : null}
      {messagesOpen ? <MessagesDialog messages={snapshot.settings.messages} dispatch={dispatch} onClose={() => setMessagesOpen(false)} /> : null}
      {itemEditor ? (
        <ItemEditor
          target={itemEditor}
          defaultBackground={snapshot.settings.defaultBackground}
          dispatch={dispatch}
          onClose={() => setItemEditor(null)}
          onEditSong={(songId) => openEditor(songId)}
        />
      ) : null}
      {editor ? (
        <SongEditor
          initial={editor}
          licenceTools={snapshot.settings.licenceTools}
          defaultBackground={snapshot.settings.defaultBackground}
          onCancel={() => setEditor(null)}
          onSave={(id, title, source, background) => {
            dispatch({ type: 'song/save', id, title, source, background });
            setEditor(null);
          }}
        />
      ) : null}
    </div>
  );
}
