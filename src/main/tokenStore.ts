import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

/** The operating system's credential protection (Electron's safeStorage), or a stand-in for tests. */
export interface SecretBox {
  available(): boolean;
  encrypt(text: string): Buffer;
  decrypt(data: Buffer): string;
}

export interface StoredKey {
  readonly token: string;
  readonly deviceName: string;
}

const TOKEN = /^[0-9a-f]{64}$/;

/**
 * Keeps the Xalt key on this computer, apart from the song library so it is never in a backup of the library or a
 * support file. It is encrypted with the Windows account when the system allows it; otherwise it is kept as plain
 * text in this user's own app folder. It is never logged and never sent to a screen.
 */
export class TokenStore {
  constructor(
    private readonly path: string,
    private readonly box: SecretBox
  ) {}

  load(): StoredKey | null {
    try {
      if (!existsSync(this.path)) return null;
      const raw: unknown = JSON.parse(readFileSync(this.path, 'utf8'));
      if (typeof raw !== 'object' || raw === null) return null;
      const r = raw as Record<string, unknown>;
      if (typeof r['data'] !== 'string' || typeof r['deviceName'] !== 'string') return null;
      const token = r['mode'] === 'safe' ? (this.box.available() ? this.box.decrypt(Buffer.from(r['data'], 'base64')) : '') : r['mode'] === 'plain' ? Buffer.from(r['data'], 'base64').toString('utf8') : '';
      return TOKEN.test(token) ? { token, deviceName: r['deviceName'].slice(0, 60) } : null;
    } catch {
      // A damaged or unreadable file just means signing in again.
      return null;
    }
  }

  save(key: StoredKey): boolean {
    if (!TOKEN.test(key.token)) return false;
    try {
      const safe = this.box.available();
      const data = (safe ? this.box.encrypt(key.token) : Buffer.from(key.token, 'utf8')).toString('base64');
      const temp = `${this.path}.tmp`;
      writeFileSync(temp, JSON.stringify({ v: 1, mode: safe ? 'safe' : 'plain', deviceName: key.deviceName.slice(0, 60), data }), { encoding: 'utf8', mode: 0o600 });
      renameSync(temp, this.path);
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      rmSync(this.path, { force: true });
    } catch {
      /* nothing to remove */
    }
  }
}
