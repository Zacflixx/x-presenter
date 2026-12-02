import { useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import { welcomeLines } from '../../core/decks';
import { styleFor } from '../../core/style';
import type { AppSettings, Background } from '../../core/types';
import { ScaledStage } from '../shared/Stage';
import { BackgroundPicker } from './BackgroundPicker';
import { Modal } from './Modal';

interface AppearanceDialogProps {
  readonly settings: AppSettings;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

/** The welcome / logo slide and the default background for everything. */
export function AppearanceDialog({ settings, dispatch, onClose }: AppearanceDialogProps): React.JSX.Element {
  const [text, setText] = useState(settings.welcome.text);
  const [image, setImage] = useState<string | null>(settings.welcome.image);
  const [background, setBackground] = useState<Background>(settings.defaultBackground);
  const [licenceTools, setLicenceTools] = useState(settings.licenceTools);

  const preview = useMemo(
    () => ({
      kind: 'logo' as const,
      lines: welcomeLines({ text, image }),
      image,
      style: styleFor(background),
      message: null,
      prop: null
    }),
    [text, image, background]
  );

  const choosePicture = async (): Promise<void> => {
    const ref = await window.xp.pickImage();
    if (ref) setImage(ref.file);
  };

  return (
    <Modal title="Appearance" onClose={onClose} wide>
      <h3 className="sub">Welcome slide</h3>
      <p className="muted2">Shown when you press Logo (L), and by any Welcome slide item in a service.</p>
      <div className="two-col">
        <div className="stack">
          <label className="field">
            <span>Welcome text (one line per row; leave empty for "Welcome")</span>
            <textarea rows={3} value={text} maxLength={400} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="row wrap">
            <button type="button" onClick={() => void choosePicture()}>
              {image ? 'Choose a different picture' : 'Choose a picture (logo)'}
            </button>
            {image ? (
              <button type="button" onClick={() => setImage(null)}>
                Remove picture
              </button>
            ) : null}
          </div>
          <p className="muted2">Pictures are copied into the app and shrunk to fit a 1080p screen. A PNG keeps its transparency.</p>
        </div>
        <div className="bg-preview" aria-label="Welcome slide preview">
          <ScaledStage view={preview} />
        </div>
      </div>

      <h3 className="sub">Default background</h3>
      <p className="muted2">Used by every song and item that does not have its own background.</p>
      <BackgroundPicker value={background} onChange={(b) => b && setBackground(b)} inheritLabel={null} inheritedFrom={background} />

      <h3 className="sub">Song licence</h3>
      <label className="row">
        <input type="checkbox" checked={licenceTools} onChange={(e) => setLicenceTools(e.target.checked)} />
        <span>My church uses CCLI (or a similar song licence)</span>
      </label>
      <p className="muted2">
        Switched off, the Licence report, the CCLI number and copyright boxes in the song editor, and the credit line are hidden, and songs shown are no longer noted. Writers can still be added to songs. Your songs and earlier notes are kept.
      </p>

      <div className="row end">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            dispatch({ type: 'settings/welcome', welcome: { text, image } });
            dispatch({ type: 'settings/background', background });
            if (licenceTools !== settings.licenceTools) dispatch({ type: 'settings/licence', on: licenceTools });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}
