import type { PresenterCommand } from './presenter';
import type { OperatorView } from './types';

/** What the phone may ask for: moving through the slides, plus Clear All, the shared screen, props and music. */
export type RemoteCommand =
  | PresenterCommand
  | { readonly type: 'clearAll' }
  | { readonly type: 'share/toggle' }
  | { readonly type: 'prop/show'; readonly id: string | null }
  | { readonly type: 'audio/toggle' }
  | { readonly type: 'audio/stop' };

/** The extra things the phone shows besides the slides. */
export interface RemoteExtras {
  /** The screen or window being shared, and whether it is the thing on screen. Null when nothing is shared. */
  readonly share: { readonly name: string; readonly showing: boolean } | null;
  readonly props: readonly { readonly id: string; readonly name: string }[];
  readonly activePropId: string | null;
  /** The music track loaded on the projector PC. Null when none is loaded. */
  readonly audio: { readonly name: string; readonly playing: boolean } | null;
}

export type RemoteView = OperatorView & { readonly remote: RemoteExtras };

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 10000;
}

/** Validates a message from the phone. Anything unexpected returns null. */
export function parseRemoteCommand(raw: unknown): RemoteCommand | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case 'next':
    case 'prev':
    case 'blank':
    case 'logo':
    case 'clear':
    case 'live':
    case 'clearAll':
    case 'share/toggle':
    case 'audio/toggle':
    case 'audio/stop':
      return { type: raw.type };
    case 'prop/show':
      if (raw.id === null) return { type: 'prop/show', id: null };
      return isId(raw.id) ? { type: 'prop/show', id: raw.id } : null;
    case 'jump':
      if (isIndex(raw.itemIndex) && isIndex(raw.sectionIndex)) {
        if (raw.slideIndex === undefined) {
          return { type: 'jump', itemIndex: raw.itemIndex, sectionIndex: raw.sectionIndex };
        }
        if (isIndex(raw.slideIndex)) {
          return { type: 'jump', itemIndex: raw.itemIndex, sectionIndex: raw.sectionIndex, slideIndex: raw.slideIndex };
        }
      }
      return null;
    default:
      return null;
  }
}

export interface NetworkInterfaceLike {
  readonly address: string;
  readonly family: string | number;
  readonly internal: boolean;
}

function isIPv4(info: NetworkInterfaceLike): boolean {
  return info.family === 'IPv4' || info.family === 4;
}

function privateRank(address: string): number {
  if (address.startsWith('192.168.')) return 0;
  if (address.startsWith('10.')) return 1;
  const m = /^172\.(\d+)\./.exec(address);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return 2;
  return 3;
}

/** Picks the address a phone on the same Wi-Fi is most likely to reach. */
export function pickLanAddress(
  interfaces: Readonly<Record<string, readonly NetworkInterfaceLike[] | undefined>>
): string | null {
  const candidates: string[] = [];
  for (const infos of Object.values(interfaces)) {
    for (const info of infos ?? []) {
      if (isIPv4(info) && !info.internal && !info.address.startsWith('169.254.')) {
        candidates.push(info.address);
      }
    }
  }
  candidates.sort((a, b) => privateRank(a) - privateRank(b));
  return candidates[0] ?? null;
}

export function buildRemoteUrl(address: string, port: number, token: string, path = '/'): string {
  return `http://${address}:${port}${path}?k=${encodeURIComponent(token)}`;
}
