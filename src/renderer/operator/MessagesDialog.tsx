import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { QuickMessage } from '../../core/types';
import { Modal } from './Modal';

interface MessagesDialogProps {
  readonly messages: readonly QuickMessage[];
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

/** Short lines that can be shown over the slides with one click, such as "Please silence your phones". */
export function MessagesDialog({ messages, dispatch, onClose }: MessagesDialogProps): React.JSX.Element {
  const [list, setList] = useState<QuickMessage[]>(() => messages.map((m) => ({ ...m })));

  return (
    <Modal title="Quick messages" onClose={onClose}>
      <p className="muted2">Each message appears along the bottom of the screen until you hide it. Keep them short.</p>
      <ul className="library">
        {list.map((m, i) => (
          <li key={m.id || `new-${i}`} className="library-item">
            <input
              className="grow"
              value={m.text}
              maxLength={120}
              aria-label={`Message ${i + 1}`}
              onChange={(e) => setList((l) => l.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            />
            <button type="button" aria-label={`Remove message ${i + 1}`} onClick={() => setList((l) => l.filter((_, j) => j !== i))}>
              Remove
            </button>
          </li>
        ))}
        {list.length === 0 ? <li className="muted2 pad">No messages yet.</li> : null}
      </ul>
      <div className="row">
        <button type="button" disabled={list.length >= 20} onClick={() => setList((l) => [...l, { id: '', text: '' }])}>
          Add a message
        </button>
        <span className="spacer" />
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            dispatch({ type: 'settings/messages', messages: list });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}
