import { parseClaim, parsePairingStart, parseServiceDetail, parseServiceList, parseSongDetail, parseSongList, XALT_API_BASE } from '../core/xaltApi';
import type { ClaimResult, PairingStart, XaltLibrarySong, XaltServiceSummary } from '../core/xaltApi';
import type { XaltService, XaltSong } from '../core/xalt';

export interface ApiRequest {
  readonly method: 'GET' | 'POST';
  readonly headers: Record<string, string>;
  readonly body?: string;
  readonly signal: AbortSignal;
  readonly redirect: 'error';
}
export type ApiFetch = (url: string, init: ApiRequest) => Promise<{ readonly ok: boolean; readonly status: number; text(): Promise<string> }>;

export type ApiFailure = 'unauthorized' | 'not_found' | 'unavailable' | 'offline' | 'invalid';
export type ApiResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly kind: ApiFailure; readonly message: string };

const TIMEOUT_MS = 15000;
const MAX_BYTES = 4_000_000;
const ID = /^[A-Za-z0-9_-]{1,80}$/;

const MESSAGES: Record<ApiFailure, string> = {
  unauthorized: 'Xalt says this computer is no longer connected. Sign in with Xalt again.',
  not_found: 'Xalt could not find that. It may have been removed.',
  unavailable: 'Xalt is not available right now. Try again in a moment.',
  offline: 'Could not reach Xalt. Check the internet connection and try again.',
  invalid: 'Xalt sent something this app cannot read.'
};

function fail(kind: ApiFailure): { ok: false; kind: ApiFailure; message: string } {
  return { ok: false, kind, message: MESSAGES[kind] };
}

/**
 * Calls the Xalt API (docs/xalt-api.md). Nothing here throws: every failure becomes a plain message.
 * Redirects are refused so the key can never be handed on to another site, and the key is never logged.
 */
export class XaltApi {
  constructor(
    private readonly doFetch: ApiFetch,
    private readonly base: string = XALT_API_BASE
  ) {}

  start(deviceName: string): Promise<ApiResult<PairingStart>> {
    return this.call('POST', '/api/presenter/connect/start', { deviceName: deviceName.slice(0, 60) }, null, parsePairingStart);
  }

  claim(secret: string): Promise<ApiResult<ClaimResult>> {
    return this.call('POST', '/api/presenter/connect/claim', { secret }, null, parseClaim);
  }

  services(token: string): Promise<ApiResult<XaltServiceSummary[]>> {
    return this.call('GET', '/api/presenter/v1/services', null, token, parseServiceList);
  }

  service(token: string, id: string): Promise<ApiResult<XaltService>> {
    if (!ID.test(id)) return Promise.resolve(fail('not_found'));
    return this.call('GET', `/api/presenter/v1/services/${encodeURIComponent(id)}`, null, token, parseServiceDetail);
  }

  songs(token: string): Promise<ApiResult<XaltLibrarySong[]>> {
    return this.call('GET', '/api/presenter/v1/songs', null, token, parseSongList);
  }

  /** One song with its chart, optionally moved into `key` (for example G). */
  song(token: string, id: string, key: string | null): Promise<ApiResult<XaltSong>> {
    if (!ID.test(id)) return Promise.resolve(fail('not_found'));
    const query = key !== null && /^[A-G][#b]?m?$/.test(key) ? `?key=${encodeURIComponent(key)}` : '';
    return this.call('GET', `/api/presenter/v1/songs/${encodeURIComponent(id)}${query}`, null, token, (json) => parseSongDetail(json, key));
  }

  private async call<T>(
    method: 'GET' | 'POST',
    path: string,
    body: unknown,
    token: string | null,
    parse: (json: unknown) => T | null
  ): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (body !== null) headers['Content-Type'] = 'application/json';
      if (token !== null) headers['Authorization'] = `Bearer ${token}`;
      const response = await this.doFetch(`${this.base}${path}`, {
        method,
        headers,
        ...(body !== null ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
        redirect: 'error'
      });
      if (response.status === 401) return fail('unauthorized');
      if (response.status === 404) return fail('not_found');
      if (!response.ok) return fail('unavailable');
      const raw = await response.text();
      if (raw.length > MAX_BYTES) return fail('invalid');
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return fail('invalid');
      }
      const value = parse(json);
      return value === null ? fail('invalid') : { ok: true, value };
    } catch {
      return fail('offline');
    } finally {
      clearTimeout(timer);
    }
  }
}
