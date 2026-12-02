import type { Cursor } from './presenter';
import type { ServiceSummary, SetlistItem } from './types';

/** One saved service (a setlist for a particular date). */
export interface ServiceRecord {
  readonly id: string;
  readonly title: string;
  /** YYYY-MM-DD */
  readonly date: string;
  readonly items: readonly SetlistItem[];
  /** Where the service was left, so opening it again resumes there. */
  readonly cursor: Cursor;
}

export const START_CURSOR: Cursor = { itemIndex: 0, sectionIndex: 0, slideIndex: 0 };
export const DEFAULT_SERVICE_TITLE = 'Sunday Service';

export function isIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** Today's date as YYYY-MM-DD in local time. */
export function todayIso(now: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function cleanTitle(title: string, fallback: string = DEFAULT_SERVICE_TITLE): string {
  return title.trim().slice(0, 80) || fallback;
}

export function newService(id: string, title: string, date: string): ServiceRecord {
  return { id, title: cleanTitle(title), date: isIsoDate(date) ? date : '1970-01-01', items: [], cursor: START_CURSOR };
}

/** A copy of a service with fresh item ids, so editing one never touches the other. */
export function duplicateService(
  source: ServiceRecord,
  id: string,
  date: string,
  newItemId: () => string
): ServiceRecord {
  return {
    id,
    title: cleanTitle(`${source.title} (copy)`),
    date: isIsoDate(date) ? date : source.date,
    items: source.items.map((item) => ({ ...item, id: newItemId() })),
    cursor: START_CURSOR
  };
}

/** Newest date first; same date sorted by title. */
export function sortServices(list: readonly ServiceRecord[]): ServiceRecord[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'en-GB'));
}

export function summarise(list: readonly ServiceRecord[]): ServiceSummary[] {
  return sortServices(list).map((s) => ({ id: s.id, title: s.title, date: s.date, itemCount: s.items.length }));
}
