import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import { BIBLE_TRANSLATIONS, passageText } from '../../core/bible';
import type { PassageResult, TranslationId } from '../../core/bible';
import { Modal } from './Modal';

interface ScriptureDialogProps {
  /** The translation to start with (remembered from last time). */
  readonly translation: TranslationId;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

const EXAMPLES = ['John 3:16', 'Psalm 46:1-3, 10-11', '1 Corinthians 13', 'Genesis 1:1-2:3', 'Jude 24-25'];

/** Find a passage in one of the bundled Bibles and add it to the service as a reading. */
export function ScriptureDialog({ translation: initial, dispatch, onClose }: ScriptureDialogProps): React.JSX.Element {
  const [translation, setTranslation] = useState<TranslationId>(initial);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<PassageResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [numbers, setNumbers] = useState(false);

  const search = (text: string, version: TranslationId = translation): void => {
    setBusy(true);
    void window.xp.lookupBible(text, version).then((r) => {
      setResult(r);
      setBusy(false);
    });
  };

  return (
    <Modal title="Scripture" onClose={onClose} wide>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          search(query);
        }}
      >
        <label className="field">
          <span>Translation</span>
          <select
            value={translation}
            onChange={(e) => {
              const next = e.target.value as TranslationId;
              setTranslation(next);
              dispatch({ type: 'settings/bible', translation: next });
              if (query.trim() !== '') search(query, next);
            }}
          >
            {BIBLE_TRANSLATIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.abbreviation}: {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grow field">
          <span>Passage, for example John 3:16 or Psalm 46:1-3</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="John 3:16" maxLength={100} />
        </label>
        <button type="submit" className="primary" disabled={busy || query.trim() === ''}>
          Find
        </button>
      </form>
      <div className="row wrap">
        <span className="muted2">Try:</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="sm"
            onClick={() => {
              setQuery(example);
              search(example);
            }}
          >
            {example}
          </button>
        ))}
      </div>

      {result && !result.ok ? (
        <p role="alert" className="scripture-error">
          {result.error}
        </p>
      ) : null}

      {result?.ok ? (
        <>
          <h3 className="sub">
            {result.label} ({result.translation})
          </h3>
          <ol className="scripture-verses" aria-label="Passage">
            {result.verses.map((v) => (
              <li key={`${v.chapter}:${v.number}`}>
                <sup>{result.verses.some((x) => x.chapter !== v.chapter) ? `${v.chapter}:${v.number}` : v.number}</sup> {v.text}
              </li>
            ))}
          </ol>
          <label className="row">
            <input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} />
            <span>Show verse numbers on the slides</span>
          </label>
        </>
      ) : null}

      <p className="muted2">{BIBLE_TRANSLATIONS.find((t) => t.id === translation)?.note ?? ''}</p>
      <div className="row end">
        <button type="button" onClick={onClose}>
          Close
        </button>
        <button
          type="button"
          className="primary"
          disabled={!result?.ok}
          onClick={() => {
            if (!result?.ok) return;
            dispatch({
              type: 'item/add',
              draft: { kind: 'reading', reference: `${result.label} (${result.translation})`, text: passageText(result.verses, numbers) },
              background: null
            });
            onClose();
          }}
        >
          Add to service as a reading
        </button>
      </div>
    </Modal>
  );
}
