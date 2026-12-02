import type { PresenterCommand } from './presenter';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 10000;
}

/** Validates a message from the phone. Anything unexpected returns null. */
export function parseRemoteCommand(raw: unknown): PresenterCommand | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case 'next':
    case 'prev':
    case 'blank':
    case 'logo':
    case 'clear':
    case 'live':
      return { type: raw.type };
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
