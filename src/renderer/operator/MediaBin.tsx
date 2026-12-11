import { useState } from 'react';
import type { AppAction, MediaTidy } from '../../core/ipc';
import { BUILT_IN_BACKGROUNDS, sameBackground, styleFor } from '../../core/style';
import type { AppSnapshot, Background, Prop } from '../../core/types';
import { mediaUrl } from '../shared/Stage';
import { Icon } from './Icons';
import { AudioPanel } from './AudioPanel';
import { PropsPanel } from './PropsPanel';
import { SharePanel } from './SharePanel';

type Tab = 'backgrounds' | 'media' | 'audio' | 'props' | 'share';

interface MediaBinProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  readonly onEditProp: (prop: Prop | null) => void;
}

export type { Tab as BinTab };

function megabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

function files(n: number): string {
  return n === 1 ? '1 file' : `${n} files`;
}

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'backgrounds', label: 'Backgrounds' },
  { id: 'media', label: 'Media' },
  { id: 'audio', label: 'Audio' },
  { id: 'props', label: 'Props' },
  { id: 'share', label: 'Share' }
];

/** The strip along the bottom: built-in gradients and the pictures you have imported. */
export function MediaBin({ snapshot, dispatch, tab, onTab, onEditProp }: MediaBinProps): React.JSX.Element {
  const { settings, operator } = snapshot;
  const [notice, setNotice] = useState<string | null>(null);
  // The tidy-up: what was found, waiting for the operator to say yes.
  const [tidy, setTidy] = useState<MediaTidy | null>(null);
  const [tidyBusy, setTidyBusy] = useState(false);
  const itemId = operator.song?.itemId ?? null;

  const apply = (background: Background, alsoDefault: boolean): void => {
    if (alsoDefault || itemId === null) {
      dispatch({ type: 'settings/background', background });
      setNotice('Set as the default background.');
    } else {
      dispatch({ type: 'item/update', itemId, draft: null, background });
      setNotice('Applied to the current item. Shift + click sets the default for everything.');
    }
  };

  const importPicture = (): void => {
    void window.xp.pickImage().then((ref) => {
      if (ref) setNotice(`Imported "${ref.name}".`);
    });
  };

  const importLoop = (): void => {
    void window.xp.pickVideo().then((ref) => {
      if (ref) setNotice(`Imported the loop "${ref.name}". It plays on the projector; this window shows one frame.`);
    });
  };

  const findUnused = (): void => {
    setTidyBusy(true);
    void window.xp
      .tidyMedia(false)
      .then((found) => {
        if (found.count === 0) {
          setTidy(null);
          setNotice('Nothing to tidy: every file is still used (files from the last day are always kept).');
        } else {
          setTidy(found);
          setNotice(null);
        }
      })
      .finally(() => setTidyBusy(false));
  };

  const removeUnused = (): void => {
    setTidyBusy(true);
    void window.xp
      .tidyMedia(true)
      .then((done) => {
        setTidy(null);
        const failed = done.failed > 0 ? ` ${files(done.failed)} could not be moved (they may be open in another program).` : '';
        setNotice(`Moved ${files(done.count)} (${megabytes(done.bytes)}) to the Recycle Bin.${failed}`);
      })
      .finally(() => setTidyBusy(false));
  };

  const count = tab === 'backgrounds' ? BUILT_IN_BACKGROUNDS.length + settings.media.length : tab === 'media' ? settings.media.length : 0;

  return (
    <section className="bin" aria-label="Media bin">
      <div className="bin-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'bin-tab on' : 'bin-tab'} onClick={() => onTab(t.id)}>
            {t.label}
          </button>
        ))}
        <span className="spacer" />
        {tab === 'share' || tab === 'audio' || tab === 'props' ? (
          <span className="muted2 bin-note">{tab === 'share' ? 'Screens and windows on this computer' : tab === 'audio' ? 'Background music, played on this computer' : 'Names and logos shown over the slides'}</span>
        ) : (
          <>
            <span className="muted2 bin-note" role="status">
              {notice ?? 'Click to apply to the current item. Shift + click for the default.'}
            </span>
            <span className="muted2">{count} items</span>
          </>
        )}
      </div>

      {tab === 'backgrounds' ? (
        <ul className="bin-items" aria-label="Backgrounds">
          {BUILT_IN_BACKGROUNDS.map((b) => {
            const style = styleFor(b.background);
            return (
              <li key={b.name}>
                <button
                  type="button"
                  className={sameBackground(b.background, settings.defaultBackground) ? 'bin-item on' : 'bin-item'}
                  onClick={(e) => apply(b.background, e.shiftKey)}
                  aria-label={`${b.name} background`}
                >
                  <span className="bin-thumb" style={{ background: style.base }} />
                  <span className="bin-name">{b.name}</span>
                </button>
              </li>
            );
          })}
          {settings.media.map((m) => {
            const isLoop = m.kind === 'video';
            const background: Background = isLoop
              ? { kind: 'video', file: m.file, poster: m.poster ?? null, maxLuminance: m.maxLuminance }
              : { kind: 'image', file: m.file, maxLuminance: m.maxLuminance };
            const thumb = isLoop ? m.poster : m.file;
            return (
              <li key={m.file} className="has-remove">
                <button
                  type="button"
                  className={sameBackground(background, settings.defaultBackground) ? 'bin-item on' : 'bin-item'}
                  onClick={(e) => apply(background, e.shiftKey)}
                  aria-label={`${m.name} picture`}
                >
                  <span className="bin-thumb" style={thumb ? { backgroundImage: `url("${mediaUrl(thumb)}")` } : undefined}>
                    {isLoop ? <span className="play-badge" aria-hidden="true">Loop</span> : null}
                  </span>
                  <span className="bin-name">{m.name}</span>
                </button>
                <button type="button" className="bin-remove" aria-label={`Remove ${m.name} from the bin`} title="Remove from the bin" onClick={() => dispatch({ type: 'media/remove', file: m.file })}>
                  <Icon name="x" size={12} />
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" className="bin-item import" onClick={importPicture}>
              <span className="bin-thumb add">
                <Icon name="plus" size={20} />
              </span>
              <span className="bin-name">Import picture...</span>
            </button>
          </li>
          <li>
            <button type="button" className="bin-item import" onClick={importLoop}>
              <span className="bin-thumb add">
                <Icon name="plus" size={20} />
              </span>
              <span className="bin-name">Import loop...</span>
            </button>
          </li>
        </ul>
      ) : null}

      {tab === 'media' ? (
        <ul className="bin-items" aria-label="Imported pictures">
          {settings.media.filter((m) => m.kind === 'image').map((m) => (
            <li key={m.file}>
              <button
                type="button"
                className="bin-item"
                title="Use as the welcome slide picture"
                onClick={() => {
                  dispatch({ type: 'settings/welcome', welcome: { text: settings.welcome.text, image: m.file } });
                  setNotice(`"${m.name}" is now the welcome slide picture.`);
                }}
              >
                <span className="bin-thumb" style={{ backgroundImage: `url("${mediaUrl(m.file)}")` }} />
                <span className="bin-name">{m.name}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="bin-item import" onClick={importPicture}>
              <span className="bin-thumb add">
                <Icon name="plus" size={20} />
              </span>
              <span className="bin-name">Import picture...</span>
            </button>
          </li>
          <li>
            <button type="button" className="bin-item import" onClick={findUnused} disabled={tidyBusy} title="Find pictures, loops and music that nothing uses any more">
              <span className="bin-thumb add">
                <Icon name="folder" size={20} />
              </span>
              <span className="bin-name">Free up space...</span>
            </button>
          </li>
          {tidy ? (
            <li className="bin-hint" role="alert">
              <p>
                {files(tidy.count)} ({megabytes(tidy.bytes)}) are not used by any song, slide, background, prop or track. They go to the Recycle Bin, so you can get them back.
              </p>
              <div className="row">
                <button type="button" className="primary sm" onClick={removeUnused} disabled={tidyBusy}>
                  Move {files(tidy.count)} to the Recycle Bin
                </button>
                <button type="button" className="sm" onClick={() => setTidy(null)} disabled={tidyBusy}>
                  Keep them
                </button>
              </div>
            </li>
          ) : null}
          <li className="bin-hint muted2">Click a picture to use it as the welcome slide picture. Video loops are not supported yet.</li>
        </ul>
      ) : null}

      {tab === 'share' ? <SharePanel snapshot={snapshot} dispatch={dispatch} /> : null}

      {tab === 'audio' ? <AudioPanel snapshot={snapshot} dispatch={dispatch} /> : null}
      {tab === 'props' ? <PropsPanel snapshot={snapshot} dispatch={dispatch} onEdit={onEditProp} /> : null}
    </section>
  );
}
