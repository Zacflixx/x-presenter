import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { Background, ItemDraft, SetlistItem } from '../../core/types';
import { BackgroundPicker } from './BackgroundPicker';
import { Modal } from './Modal';

export type ItemEditorTarget =
  | { readonly mode: 'add'; readonly draft: ItemDraft }
  | { readonly mode: 'edit'; readonly item: SetlistItem };

interface ItemEditorProps {
  readonly target: ItemEditorTarget;
  readonly defaultBackground: Background;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
  /** Opens the song editor (for a song item). */
  readonly onEditSong: (songId: string) => void;
}

const TITLES = { notice: 'Notice', reading: 'Reading', welcome: 'Welcome slide', closing: 'Closing', countdown: 'Countdown', slides: 'Imported slides', header: 'Header' } as const;

function startDraft(target: ItemEditorTarget): ItemDraft | null {
  if (target.mode === 'add') return target.draft;
  const item = target.item;
  switch (item.kind) {
    case 'notice':
      return { kind: 'notice', title: item.title, body: item.body };
    case 'reading':
      return { kind: 'reading', reference: item.reference, text: item.text };
    case 'welcome':
      return { kind: 'welcome' };
    case 'closing':
      return { kind: 'closing', text: item.text };
    case 'countdown':
      return { kind: 'countdown', title: item.title, minutes: item.minutes };
    case 'slides':
      return { kind: 'slides', title: item.title, slides: item.slides };
    case 'header':
      return { kind: 'header', title: item.title };
    case 'song':
      return null;
  }
}

export function ItemEditor({ target, defaultBackground, dispatch, onClose, onEditSong }: ItemEditorProps): React.JSX.Element {
  const [draft, setDraft] = useState<ItemDraft | null>(() => startDraft(target));
  const [background, setBackground] = useState<Background | null>(target.mode === 'edit' ? (target.item.background ?? null) : null);
  const adding = target.mode === 'add';
  const kind = draft?.kind ?? 'song';
  const heading = draft ? `${adding ? 'Add' : 'Edit'} ${TITLES[draft.kind].toLowerCase()}` : 'Edit song item';
  const valid =
    draft === null ||
    (draft.kind === 'notice' && (draft.title.trim() !== '' || draft.body.trim() !== '')) ||
    (draft.kind === 'reading' && (draft.reference.trim() !== '' || draft.text.trim() !== '')) ||
    draft.kind === 'welcome' ||
    draft.kind === 'slides' ||
    draft.kind === 'countdown' ||
    (draft.kind === 'header' && draft.title.trim() !== '') ||
    draft.kind === 'closing';

  const save = (): void => {
    if (target.mode === 'add' && draft) {
      dispatch({ type: 'item/add', draft, background });
    } else if (target.mode === 'edit') {
      dispatch({ type: 'item/update', itemId: target.item.id, draft, background });
    }
    onClose();
  };

  return (
    <Modal title={heading} onClose={onClose} wide>
      {draft?.kind === 'notice' ? (
        <>
          <label className="field">
            <span>Heading (shown big on its own slide)</span>
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} />
          </label>
          <label className="field">
            <span>Details. A blank line starts a new slide.</span>
            <textarea rows={6} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          </label>
        </>
      ) : null}

      {draft?.kind === 'reading' ? (
        <>
          <label className="field">
            <span>Reference, for example Psalm 46:1-5</span>
            <input value={draft.reference} onChange={(e) => setDraft({ ...draft, reference: e.target.value })} maxLength={120} />
          </label>
          <label className="field">
            <span>Passage. Paste it in; long text is split into slides at sentence ends, and a blank line starts a new slide.</span>
            <textarea rows={9} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
          </label>
          <p className="muted2">Check the licence for the Bible translation you paste in. Public-domain translations such as the KJV or WEB are safe to use.</p>
        </>
      ) : null}

      {draft?.kind === 'closing' ? (
        <label className="field">
          <span>Closing words (leave empty for a default blessing). A blank line starts a new slide.</span>
          <textarea rows={5} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
        </label>
      ) : null}

      {draft?.kind === 'countdown' ? (
        <>
          <label className="field">
            <span>Message shown under the time</span>
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} placeholder="Service begins shortly" />
          </label>
          <label className="field">
            <span>Length in minutes</span>
            <input type="number" min={1} max={180} value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: Number(e.target.value) || 1 })} />
          </label>
          <p className="muted2">Start it from Timers & messages on the right. The time counts down on the screen.</p>
        </>
      ) : null}

      {draft?.kind === 'header' ? (
        <label className="field">
          <span>Heading in the playlist</span>
          <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} placeholder="For example Sermon" autoFocus />
        </label>
      ) : null}

      {draft?.kind === 'welcome' ? (
        <p className="muted2">This slide shows the welcome text and picture from Appearance.</p>
      ) : null}

      {draft?.kind === 'slides' ? (
        <>
          <label className="field">
            <span>Name in the setlist</span>
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={120} placeholder="Slides" />
          </label>
          <p className="muted2">{draft.slides.length} {draft.slides.length === 1 ? 'slide' : 'slides'} imported. To change the slides themselves, edit them in PowerPoint or Canva and import again.</p>
        </>
      ) : null}

      {kind === 'song' && target.mode === 'edit' && target.item.kind === 'song' ? (
        <div className="row">
          <button
            type="button"
            onClick={() => {
              if (target.item.kind === 'song') onEditSong(target.item.songId);
            }}
          >
            Edit the song text
          </button>
          <span className="muted2">The background below applies to this service only.</span>
        </div>
      ) : null}

      <h3 className="sub">Background</h3>
      <BackgroundPicker
        value={background}
        onChange={setBackground}
        inheritLabel={kind === 'song' ? "Song's own / default" : 'Default'}
        inheritedFrom={defaultBackground}
      />

      <div className="row end">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!valid} onClick={save}>
          {adding ? 'Add to service' : 'Save'}
        </button>
      </div>
    </Modal>
  );
}

