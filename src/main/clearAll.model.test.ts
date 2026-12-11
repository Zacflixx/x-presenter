import { describe, expect, it } from 'vitest';
import { AppModel } from './model';
import type { Persistence, StoredData } from './persistence';

class MemoryPersistence implements Persistence {
  data: StoredData | null = null;
  load(): StoredData | null {
    return this.data;
  }
  save(data: StoredData): void {
    this.data = data;
  }
}

function makeModel(): AppModel {
  let n = 0;
  return new AppModel(new MemoryPersistence(), { newId: () => `id${++n}`, newToken: () => 'token-token-token', now: () => new Date(2026, 11, 6, 10, 0, 0) }, () => undefined);
}

/** Puts a prop, a quick message and music on, with the first slide live. */
function busyModel(): AppModel {
  const model = makeModel();
  const song = model.snapshot().songs[0];
  if (!song) throw new Error('no sample song');
  model.dispatch({ type: 'setlist/add', songId: song.id });
  model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
  model.dispatch({ type: 'live' });
  model.dispatch({ type: 'prop/save', prop: { id: '', kind: 'text', name: 'Speaker', title: 'Pat Example', subtitle: 'Guest', image: null, position: 'bottom-left', size: 30 } });
  const prop = model.getSettings().props[0];
  model.dispatch({ type: 'prop/show', id: prop?.id ?? null });
  model.dispatch({ type: 'settings/messages', messages: [{ id: '', text: 'Please move your car' }] });
  model.dispatch({ type: 'message/show', id: model.getSettings().messages[0]?.id ?? null });
  model.addMedia({ kind: 'audio', file: 'track.mp3', name: 'Track', durationMs: 60000, maxLuminance: 0 });
  model.dispatch({ type: 'audio/play', file: 'track.mp3' });
  return model;
}

describe('AppModel: what the phone remote sees', () => {
  it('lists the shared screen, the props and the music', () => {
    const model = busyModel();
    const view = model.remoteView();
    expect(view.remote.share).toBeNull();
    expect(view.remote.props.map((p) => p.name)).toContain('Speaker');
    expect(view.remote.activePropId).toBe(model.snapshot().activePropId);
    expect(view.remote.audio).toEqual({ name: 'Track', playing: true });
    model.dispatch({ type: 'audio/toggle' });
    expect(model.remoteView().remote.audio?.playing).toBe(false);
    model.dispatch({ type: 'prop/show', id: null });
    expect(model.remoteView().remote.activePropId).toBeNull();
  });
});

describe('AppModel: Clear All and Clear Slide', () => {
  it('Clear All takes off the text, the prop, the message and the music, and pressing it again keeps it clear', () => {
    const model = busyModel();
    const before = model.snapshot();
    expect(before.activePropId).not.toBeNull();
    expect(before.activeMessageId).not.toBeNull();
    expect(before.audio?.playing).toBe(true);

    model.dispatch({ type: 'clearAll' });
    const after = model.snapshot();
    expect(after.operator.mode).toBe('clear');
    expect(after.activePropId).toBeNull();
    expect(after.activeMessageId).toBeNull();
    expect(after.audio?.playing).toBe(false);

    model.dispatch({ type: 'clearAll' });
    expect(model.snapshot().operator.mode).toBe('clear');
  });

  it('Clear Slide only hides the text, and brings it back when pressed again', () => {
    const model = busyModel();
    model.dispatch({ type: 'clear' });
    const after = model.snapshot();
    expect(after.operator.mode).toBe('clear');
    expect(after.activePropId).not.toBeNull();
    expect(after.activeMessageId).not.toBeNull();
    expect(after.audio?.playing).toBe(true);
    model.dispatch({ type: 'clear' });
    expect(model.snapshot().operator.mode).toBe('live');
  });
});

describe('AppModel: media references for the tidy-up', () => {
  it('names files used by settings, services and the undo history', () => {
    const model = busyModel();
    model.dispatch({ type: 'item/add', draft: { kind: 'notice', title: 'Notices', body: 'Tea after the service' }, background: { kind: 'image', file: 'eeee-5555.jpg', maxLuminance: 0.5 } });
    expect(model.mediaReferences()).toContain('track.mp3');
    expect(model.mediaReferences()).toContain('eeee-5555.jpg');
    // Removed from the service, but still in the undo history, so it must be kept.
    model.dispatch({ type: 'setlist/clear' });
    expect(model.mediaReferences()).toContain('eeee-5555.jpg');
    expect(model.mediaReferences()).not.toContain('ffff-6666.jpg');
  });
});
