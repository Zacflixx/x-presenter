import { createModel } from 'vosk-browser';
import type { KaldiRecognizer, Model } from 'vosk-browser';

/**
 * The hidden listening window for Follow along. It opens the microphone, runs the speech engine on this computer
 * (nothing is sent anywhere) and reports the words it hears. It is closed whenever Follow along is off.
 */
const MODEL_URL = 'xp-media://asset/vosk-model.tar.gz';

let model: Model | null = null;
let recogniser: KaldiRecognizer | null = null;
let words: readonly string[] = [];
let started = false;

function grammarOf(list: readonly string[]): string | undefined {
  // Only the words in the service's songs, plus "unknown" so other sounds are not forced into a lyric word.
  return list.length === 0 ? undefined : JSON.stringify([...list, '[unk]']);
}

function makeRecogniser(sampleRate: number): void {
  if (!model) return;
  recogniser?.remove();
  const next = new model.KaldiRecognizer(sampleRate, grammarOf(words));
  next.on('result', (m) => {
    if (m.event === 'result') window.xp.reportFollowHeard(m.result.text, true);
  });
  next.on('partialresult', (m) => {
    if (m.event === 'partialresult') window.xp.reportFollowHeard(m.result.partial, false);
  });
  recogniser = next;
}

async function start(): Promise<void> {
  if (started) return;
  started = true;
  window.xp.reportFollowState('loading', null);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    model = await createModel(MODEL_URL);
    const context = new AudioContext();
    makeRecogniser(context.sampleRate);
    const source = context.createMediaStreamSource(stream);
    const node = context.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (event) => {
      recogniser?.acceptWaveformFloat(event.inputBuffer.getChannelData(0), context.sampleRate);
    };
    source.connect(node);
    // The processor must be connected onward to run; it outputs silence.
    node.connect(context.destination);
    stream.getAudioTracks().forEach((track) => {
      track.onended = () => window.xp.reportFollowState('error', 'The microphone was disconnected.');
    });
    window.xp.reportFollowState('listening', null);
    window.xp.onFollowStatus((status) => {
      if (status.words.length !== words.length) {
        words = status.words;
        makeRecogniser(context.sampleRate);
      }
    });
  } catch (error) {
    const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'NotFoundError');
    window.xp.reportFollowState('error', denied ? 'No microphone could be used. Check that one is plugged in and that Windows allows microphone access for apps.' : 'The speech engine could not start.');
  }
}

void window.xp.getFollowStatus().then((status) => {
  words = status.words;
  if (status.on) void start();
});
