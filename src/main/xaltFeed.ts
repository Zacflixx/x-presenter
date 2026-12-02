import { parseFeed } from '../core/xalt';
import type { FeedResult } from '../core/xalt';

export type FetchLike = (url: string, init: { signal: AbortSignal; headers: Record<string, string>; redirect: 'error' }) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}>;

const TIMEOUT_MS = 15000;
const MAX_BYTES = 4_000_000;

/** Fetches the setlist feed from Xalt. Never throws: every failure becomes a plain message. */
export async function fetchXaltFeed(url: string, doFetch: FetchLike): Promise<FeedResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // A redirect is refused so the private link can never be handed on to another site.
    const response = await doFetch(url, { signal: controller.signal, headers: { Accept: 'application/json' }, redirect: 'error' });
    if (response.status === 404) return { ok: false, message: 'Xalt does not know that link. Make a new one in Xalt and paste it again.' };
    if (!response.ok) return { ok: false, message: 'Xalt is not available right now. Try again in a moment.' };
    const body = await response.text();
    if (body.length > MAX_BYTES) return { ok: false, message: 'Xalt sent far more than expected, so it was ignored.' };
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return { ok: false, message: 'Xalt sent something this app cannot read.' };
    }
    return parseFeed(json);
  } catch {
    return { ok: false, message: 'Could not reach Xalt. Check the internet connection and try again.' };
  } finally {
    clearTimeout(timer);
  }
}
