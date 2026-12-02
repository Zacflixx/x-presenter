/** Works out which bytes of a file to send for an HTTP "Range" header. Pure, so it can be tested. */
export type RangeResult =
  | { readonly ok: true; readonly partial: boolean; readonly start: number; readonly end: number }
  | { readonly ok: false };

export function resolveRange(size: number, header: string | null): RangeResult {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || size <= 0) return { ok: true, partial: false, start: 0, end: Math.max(0, size - 1) };
  const first = match[1] ?? '';
  const last = match[2] ?? '';
  let start: number;
  let end = size - 1;
  if (first === '' && last !== '') {
    start = Math.max(0, size - Number(last)); // the last N bytes
  } else {
    start = first === '' ? 0 : Number(first);
    end = last === '' ? size - 1 : Math.min(Number(last), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return { ok: false };
  return { ok: true, partial: true, start, end };
}
