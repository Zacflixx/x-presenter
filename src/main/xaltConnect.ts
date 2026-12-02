import { NOT_CONNECTED } from '../core/xaltApi';
import type { XaltConnectInfo } from '../core/xaltApi';
import type { ApiResult, XaltApi } from './xaltApi';
import type { TokenStore } from './tokenStore';

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface ConnectDeps {
  readonly api: XaltApi;
  readonly store: TokenStore;
  /** Opens a page in the person's own browser. Only ever given a checked Xalt address. */
  readonly openExternal: (url: string) => void;
  readonly deviceName: () => string;
  readonly now: () => number;
  readonly scheduler: Scheduler;
  /** Called whenever what the operator sees has changed. */
  readonly onChange: () => void;
}

const POLL_MS = 2500;
const MAX_FAILURES = 6;

/**
 * "Sign in with Xalt". Shows a code, waits (polling every few seconds) for the person to press Allow in Xalt,
 * then holds the key in the main process only. If Xalt says the key no longer works, it is forgotten at once.
 */
export class XaltConnect {
  private token: string | null = null;
  private deviceName: string | null = null;
  private info: XaltConnectInfo = NOT_CONNECTED;
  private secret: string | null = null;
  private timer: unknown = null;
  private failures = 0;
  /** Stops an old poll from acting after a cancel or a new sign-in. */
  private run = 0;

  constructor(private readonly deps: ConnectDeps) {
    const saved = deps.store.load();
    if (saved) {
      this.token = saved.token;
      this.deviceName = saved.deviceName;
      this.info = { ...NOT_CONNECTED, connected: true, deviceName: saved.deviceName };
    }
  }

  status(): XaltConnectInfo {
    return this.info;
  }

  /** Begins signing in: gets a code, shows it, and opens the Xalt page. */
  async startPairing(): Promise<void> {
    if (this.info.phase === 'waiting') return;
    this.stopPolling();
    const run = ++this.run;
    const name = this.deps.deviceName();
    this.set({ ...this.base(), phase: 'waiting', message: 'Getting a code from Xalt...' });
    const started = await this.deps.api.start(name);
    if (run !== this.run) return;
    if (!started.ok) {
      this.set({ ...this.base(), phase: 'error', message: started.message });
      return;
    }
    this.secret = started.value.secret;
    this.deviceName = name;
    this.set({ ...this.base(), phase: 'waiting', code: started.value.code, expiresAt: started.value.expiresAt, message: null });
    this.deps.openExternal(started.value.verifyUrl);
    this.failures = 0;
    this.schedule(run, started.value.expiresAt);
  }

  /** Gives up on the code that is showing. */
  cancel(): void {
    this.run++;
    this.stopPolling();
    this.set(this.base());
  }

  /** Forgets the key on this computer. (The person can also Disconnect it in Xalt, under Your profile.) */
  signOut(): void {
    this.run++;
    this.stopPolling();
    this.forget();
    this.set(NOT_CONNECTED);
  }

  /**
   * Makes a call with the key. With no key, or when Xalt refuses it (401), the key is forgotten and the person
   * is told to sign in again. The key never leaves this class.
   */
  async withKey<T>(fn: (token: string) => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
    const token = this.token;
    if (token === null) return { ok: false, kind: 'unauthorized', message: 'Sign in with Xalt first.' };
    const result = await fn(token);
    if (!result.ok && result.kind === 'unauthorized' && this.token === token) {
      this.forget();
      this.set({ ...NOT_CONNECTED, phase: 'error', message: result.message });
    }
    return result;
  }

  dispose(): void {
    this.run++;
    this.stopPolling();
  }

  // ---- internals ----

  private base(): XaltConnectInfo {
    return this.token !== null ? { ...NOT_CONNECTED, connected: true, deviceName: this.deviceName } : NOT_CONNECTED;
  }

  private forget(): void {
    this.token = null;
    this.deviceName = null;
    this.secret = null;
    this.deps.store.clear();
  }

  private set(next: XaltConnectInfo): void {
    this.info = next;
    this.deps.onChange();
  }

  private stopPolling(): void {
    if (this.timer !== null) this.deps.scheduler.clearTimeout(this.timer);
    this.timer = null;
    this.secret = null;
  }

  private schedule(run: number, expiresAt: number): void {
    this.timer = this.deps.scheduler.setTimeout(() => {
      this.timer = null;
      void this.poll(run, expiresAt).catch(() => undefined);
    }, POLL_MS);
  }

  private async poll(run: number, expiresAt: number): Promise<void> {
    if (run !== this.run || this.secret === null) return;
    if (this.deps.now() >= expiresAt) {
      this.stopPolling();
      this.set({ ...this.base(), phase: 'error', message: 'The code ran out. Press Sign in with Xalt to get a new one.' });
      return;
    }
    const answer = await this.deps.api.claim(this.secret);
    if (run !== this.run) return;
    if (!answer.ok) {
      // A short outage while waiting is fine; keep trying until the code runs out, but not for ever.
      this.failures++;
      if (answer.kind === 'invalid' || this.failures >= MAX_FAILURES) {
        this.stopPolling();
        this.set({ ...this.base(), phase: 'error', message: answer.message });
        return;
      }
      this.schedule(run, expiresAt);
      return;
    }
    this.failures = 0;
    switch (answer.value.status) {
      case 'pending':
        this.schedule(run, expiresAt);
        return;
      case 'approved': {
        const name = this.deviceName ?? this.deps.deviceName();
        const saved = this.deps.store.save({ token: answer.value.token, deviceName: name });
        this.stopPolling();
        this.token = answer.value.token;
        this.deviceName = name;
        // If it could not be stored, it still works until X-Presenter is closed.
        this.set({ ...NOT_CONNECTED, connected: true, deviceName: name, message: saved ? null : 'Connected, but the key could not be kept. You will need to sign in again next time.' });
        return;
      }
      case 'expired':
        this.stopPolling();
        this.set({ ...this.base(), phase: 'error', message: 'The code ran out. Press Sign in with Xalt to get a new one.' });
        return;
      case 'unknown':
        this.stopPolling();
        this.set({ ...this.base(), phase: 'error', message: 'Xalt did not recognise that sign-in. Press Sign in with Xalt to try again.' });
        return;
    }
  }
}
