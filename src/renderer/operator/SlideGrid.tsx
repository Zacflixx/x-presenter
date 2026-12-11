import { useEffect, useRef, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import { partKeyOf } from '../../core/partKeys';
import type { OperatorView, SectionKind, SongOverview, StageStyle } from '../../core/types';
import { useContextMenu } from '../shared/ContextMenu';
import { usePersistedNumber } from '../shared/layout';
import type { MenuEntry } from '../shared/ContextMenu';
import { Backdrop, mediaUrl } from '../shared/Stage';

interface SlideGridProps {
  readonly view: OperatorView;
  readonly dispatch: (action: AppAction) => void;
  /** Edit the song or item on screen. */
  readonly onEdit: () => void;
  readonly onEditItem: (itemId: string) => void;
  readonly onReflow: () => void;
}

interface ThumbProps {
  readonly style: StageStyle;
  readonly lines: readonly string[];
  readonly image: string | null;
  /** The picture fills the whole slide (an imported picture slide). */
  readonly fill?: boolean;
  readonly kind: SectionKind | 'announcement';
  readonly label: string;
  readonly number: number;
  readonly live: boolean;
  readonly next: boolean;
  readonly ariaLabel: string;
  readonly onClick: () => void;
  readonly onContext: (event: React.MouseEvent) => void;
  /** Double-click: start editing the words (a song slide), or open the item's editor. */
  readonly onEditStart?: () => void;
  /** Set while the words are being edited in place. */
  readonly edit?: { readonly initial: string; readonly onSave: (text: string) => void; readonly onCancel: () => void };
  readonly drag?: {
    readonly index: number;
    readonly dragging: boolean;
    readonly over: boolean;
    readonly onStart: () => void;
    readonly onOver: () => void;
    readonly onDrop: () => void;
    readonly onEnd: () => void;
    readonly onMove: (delta: -1 | 1) => void;
  };
}

/** A slide thumbnail: the real background with the words on top, and a coloured group bar underneath. */
/**
 * The words of a slide being edited in place. Enter or clicking away saves (into the song, so the library keeps it),
 * Shift + Enter adds a line, Escape throws the change away.
 */
function SlideEditor({ initial, onSave, onCancel }: { initial: string; onSave: (text: string) => void; onCancel: () => void }): React.JSX.Element {
  const [text, setText] = useState(initial);
  const done = useRef(false);
  const finish = (save: boolean): void => {
    if (done.current) return;
    done.current = true;
    if (save && text !== initial) onSave(text);
    else onCancel();
  };
  return (
    <textarea
      className="thumb-edit"
      value={text}
      autoFocus
      spellCheck
      rows={Math.max(2, text.split('\n').length)}
      aria-label="Words of this slide. Enter saves, Shift and Enter adds a line, Escape cancels."
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(true)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }}
    />
  );
}

function Thumb({ style, lines, image, fill, kind, label, number, live, next, ariaLabel, onClick, onContext, onEditStart, edit, drag }: ThumbProps): React.JSX.Element {
  const dark = style.textColor !== '#ffffff';
  const className = `thumb${live ? ' live' : ''}${next ? ' next' : ''}${drag?.dragging ? ' dragging' : ''}${drag?.over ? ' drop' : ''}${edit ? ' editing' : ''}`;
  if (edit) {
    return (
      <div className={className} data-kind={kind}>
        <span className="thumb-pic" style={{ background: style.base }}>
          <Backdrop style={style} />
          <span className="thumb-body">
            <SlideEditor initial={edit.initial} onSave={edit.onSave} onCancel={edit.onCancel} />
          </span>
        </span>
        <span className="thumb-bar">
          <span>{label}</span>
          <span>{number}</span>
        </span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      data-kind={kind}
      data-slide-index={drag?.index}
      aria-current={live ? 'true' : undefined}
      aria-label={ariaLabel}
      draggable={drag !== undefined}
      onClick={onClick}
      onDoubleClick={onEditStart}
      onContextMenu={onContext}
      onDragStart={(e) => {
        if (!drag) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(drag.index));
        drag.onStart();
      }}
      onDragOver={(e) => {
        if (!drag) return;
        e.preventDefault();
        drag.onOver();
      }}
      onDrop={(e) => {
        if (!drag) return;
        e.preventDefault();
        drag.onDrop();
      }}
      onDragEnd={() => drag?.onEnd()}
      onKeyDown={(e) => {
        if (drag && e.altKey && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          drag.onMove(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
        }
      }}
    >
      <span className="thumb-pic" style={{ background: style.base }}>
        <Backdrop style={style} />
        {live ? <span className="live-dot corner" aria-hidden="true" /> : null}
        <span className="thumb-body">
          {image && fill ? (
            <img className="thumb-fill" src={mediaUrl(image)} alt="" />
          ) : (
            <>
              {image ? <img className="thumb-img" src={mediaUrl(image)} alt="" /> : null}
              <span className={dark ? 'thumb-text dark' : 'thumb-text'}>{lines.join('\n')}</span>
            </>
          )}
        </span>
      </span>
      <span className="thumb-bar">
        <span>{label}</span>
        <span>{number}</span>
      </span>
    </button>
  );
}

function CueBar({ song, dispatch }: { song: SongOverview; dispatch: (a: AppAction) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  const save = (): void => {
    if (draft !== null && draft.trim() !== (song.cue ?? '')) {
      dispatch({ type: 'setlist/cue', itemId: song.itemId, cue: draft });
    }
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <div className="cue editing">
        <span className="cue-label">CUE</span>
        <input
          autoFocus
          value={draft}
          maxLength={300}
          aria-label="Cue note for this item"
          placeholder="For example: Hold on the chorus, then move to verse 4"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') {
              e.stopPropagation();
              setDraft(null);
            }
          }}
        />
      </div>
    );
  }
  return (
    <button type="button" className="cue" onClick={() => setDraft(song.cue ?? '')} aria-label="Edit cue note for this item">
      <span className="cue-label">CUE</span>
      <span className={song.cue ? '' : 'muted2'}>{song.cue ?? 'Add a cue note for this item'}</span>
    </button>
  );
}

export function SlideGrid({ view, dispatch, onEdit, onEditItem, onReflow }: SlideGridProps): React.JSX.Element {
  const song = view.song;
  const ctx = useContextMenu();
  const [thumbMin, setThumbMin] = usePersistedNumber('thumb-min', 176, 110, 360);
  const [editing, setEditing] = useState<number | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const focusAfter = useRef<number | null>(null);

  // After a slide is moved with the keyboard, keep the keyboard focus on it.
  useEffect(() => {
    if (focusAfter.current === null) return;
    const target = document.querySelector<HTMLElement>(`[data-slide-index="${focusAfter.current}"]`);
    focusAfter.current = null;
    target?.focus();
  }, [song?.slides]);

  if (!song) {
    return (
      <section className="centre empty" aria-label="Slides">
        <h2>Nothing in the service yet</h2>
        <p className="muted2">Double-click a song in the Library, or use the Announcements folder, to add the first item.</p>
      </section>
    );
  }

  const total = song.slides.length;
  const canReorder = song.itemKind === 'song';
  const jump = (sectionIndex: number, slideIndex?: number): void =>
    dispatch(
      slideIndex === undefined
        ? { type: 'jump', itemIndex: song.itemIndex, sectionIndex }
        : { type: 'jump', itemIndex: song.itemIndex, sectionIndex, slideIndex }
    );
  const move = (from: number, to: number): void => {
    if (to < 0 || to >= total || from === to) return;
    focusAfter.current = to;
    dispatch({ type: 'item/slideMove', itemId: song.itemId, from, to });
  };

  const slideMenu = (index: number, sectionIndex: number, slideIndex: number, lines: readonly string[]): readonly MenuEntry[] => [
    { label: 'Go live', hint: 'Click', onSelect: () => jump(sectionIndex, slideIndex) },
    'separator',
    ...(song.itemKind === 'song' ? ([{ label: 'Edit these words here', hint: 'Double-click', onSelect: () => setEditing(index) }] as readonly MenuEntry[]) : []),
    { label: song.itemKind === 'song' ? 'Edit song...' : 'Edit item...', hint: 'Ctrl E', onSelect: onEdit },
    ...(song.itemKind === 'song'
      ? ([
          { label: 'Reflow lines per slide...', onSelect: onReflow },
          ...(song.songId && song.hasChords
            ? ([
                { label: 'Transpose up a semitone', onSelect: () => song.songId && dispatch({ type: 'song/transpose', id: song.songId, steps: 1 }) },
                { label: 'Transpose down a semitone', onSelect: () => song.songId && dispatch({ type: 'song/transpose', id: song.songId, steps: -1 }) }
              ] as readonly MenuEntry[])
            : []),
          'separator',
          { label: 'Duplicate slide', onSelect: () => dispatch({ type: 'item/slideDuplicate', itemId: song.itemId, index }) },
          { label: 'Move earlier', hint: 'Alt ←', disabled: index === 0, onSelect: () => move(index, index - 1) },
          { label: 'Move later', hint: 'Alt →', disabled: index >= total - 1, onSelect: () => move(index, index + 1) },
          { label: 'Remove from this service', disabled: total <= 1, onSelect: () => dispatch({ type: 'item/slideRemove', itemId: song.itemId, index }) },
          ...(song.customOrder ? [{ label: 'Restore song order', onSelect: () => dispatch({ type: 'item/slideReset', itemId: song.itemId }) }] : [])
        ] as readonly MenuEntry[])
      : []),
    'separator',
    { label: 'Copy words', onSelect: () => void navigator.clipboard.writeText(lines.join(String.fromCharCode(10))).catch(() => undefined) }
  ];

  const preMenu = (itemIndex: number, itemId: string, lines: readonly string[]): readonly MenuEntry[] => [
    { label: 'Go live', hint: 'Click', onSelect: () => dispatch({ type: 'jump', itemIndex, sectionIndex: 0 }) },
    { label: 'Edit...', onSelect: () => onEditItem(itemId) },
    { label: 'Duplicate', onSelect: () => dispatch({ type: 'setlist/duplicate', itemId }) },
    { label: 'Remove from the service', onSelect: () => dispatch({ type: 'setlist/remove', itemId }) },
    'separator',
    { label: 'Copy words', onSelect: () => void navigator.clipboard.writeText(lines.join(String.fromCharCode(10))).catch(() => undefined) }
  ];

  return (
    <section className="centre" aria-label="Slides">
      {ctx.menu}
      <div className="song-head">
        <h2 className="song-title">{song.title}</h2>
        {song.key ? <span className="keychip">Key {song.key}</span> : null}
        <span className="muted2">{song.author ?? ''}</span>
        <span className="spacer" />
        <label className="size-pick">
          <span className="muted2">Slide size</span>
          <input type="range" min={110} max={360} step={10} value={thumbMin} aria-label="Slide thumbnail size" onChange={(e) => setThumbMin(Number(e.target.value))} />
        </label>
        <div className="jump" role="group" aria-label="Jump to section">
          <span className="muted2">Jump</span>
          {song.sections.map((section, i) => (
            <button
              key={section.index}
              type="button"
              className={section.active ? 'jchip on' : 'jchip'}
              data-kind={section.kind}
              aria-pressed={section.active}
              aria-label={`Jump to ${section.label}${i < 9 ? `, key ${i + 1}` : ''}, letter ${partKeyOf(section.kind)}`}
              onClick={() => jump(section.index)}
            >
              {section.short}
              {i < 9 ? <kbd>{i + 1}</kbd> : null}
              <kbd className="part-key" title={`Press ${partKeyOf(section.kind)} to go to the next ${section.kind}`}>{partKeyOf(section.kind)}</kbd>
            </button>
          ))}
        </div>
      </div>

      <div className="grid-scroll" style={{ '--thumb-min': `${thumbMin}px` } as React.CSSProperties}>
        {view.preService.length > 0 ? (
          <>
            <div className="group-head">
              <span>PRE-SERVICE</span>
              <span className="muted2">{view.preService.length} {view.preService.length === 1 ? 'item' : 'items'}</span>
            </div>
            <div className="thumbs" role="list" aria-label="Pre-service items">
              {view.preService.map((p) => (
                <div role="listitem" key={p.itemId}>
                  <Thumb
                    style={p.view.style}
                    lines={p.view.lines}
                    image={p.view.image}
                    kind="announcement"
                    label={p.title}
                    number={p.slideCount}
                    live={false}
                    next={false}
                    ariaLabel={`${p.title}, ${p.slideCount} slides`}
                    onClick={() => dispatch({ type: 'jump', itemIndex: p.itemIndex, sectionIndex: 0 })}
                    onContext={(e) => ctx.open(e, preMenu(p.itemIndex, p.itemId, p.view.lines))}
                    onEditStart={() => onEditItem(p.itemId)}
                  />
                </div>
              ))}
            </div>
          </>
        ) : null}

        <div className="group-head">
          <span>{song.title.toUpperCase()}</span>
          <span className="muted2">
            {total} {total === 1 ? 'slide' : 'slides'} &middot; slide {song.currentSlide + 1} live
          </span>
          {song.customOrder ? (
            <button type="button" className="linkish" onClick={() => dispatch({ type: 'item/slideReset', itemId: song.itemId })}>
              Restore song order
            </button>
          ) : null}
          {canReorder ? <span className="spacer muted2 right">Drag slides, or Alt + arrow keys, to reorder them for this service</span> : null}
        </div>
        <ul className="thumbs" aria-label="All slides in this item">
          {song.slides.map((s) => (
            <li key={s.index}>
              <Thumb
                style={s.style}
                lines={s.lines}
                image={s.image}
                fill={s.fill === true}
                kind={song.itemKind === 'song' ? s.kind : 'announcement'}
                label={s.sectionLabel}
                number={s.index + 1}
                live={s.current}
                next={s.next}
                ariaLabel={`Slide ${s.index + 1}, ${s.sectionLabel}${s.current ? ', live' : s.next ? ', next' : ''}: ${s.lines[0] ?? ''}`}
                onClick={() => jump(s.sectionIndex, s.slideIndex)}
                onContext={(e) => ctx.open(e, slideMenu(s.index, s.sectionIndex, s.slideIndex, s.lines))}
                onEditStart={() => (s.raw != null ? setEditing(s.index) : onEdit())}
                {...(editing === s.index && s.raw != null
                  ? {
                      edit: {
                        initial: s.raw,
                        onSave: (text: string) => {
                          setEditing(null);
                          dispatch({ type: 'song/editSlide', itemId: song.itemId, sectionIndex: s.sectionIndex, slideIndex: s.slideIndex, text });
                        },
                        onCancel: () => setEditing(null)
                      }
                    }
                  : {})}
                {...(canReorder
                  ? {
                      drag: {
                        index: s.index,
                        dragging: dragFrom === s.index,
                        over: dragOver === s.index && dragFrom !== null && dragFrom !== s.index,
                        onStart: () => setDragFrom(s.index),
                        onOver: () => setDragOver(s.index),
                        onDrop: () => {
                          if (dragFrom !== null) move(dragFrom, s.index);
                          setDragFrom(null);
                          setDragOver(null);
                        },
                        onEnd: () => {
                          setDragFrom(null);
                          setDragOver(null);
                        },
                        onMove: (delta: -1 | 1) => move(s.index, s.index + delta)
                      }
                    }
                  : {})}
              />
            </li>
          ))}
        </ul>
      </div>

      <CueBar key={song.itemId} song={song} dispatch={dispatch} />
    </section>
  );
}

