export const NONE = '—';

const twoDecimals = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

export const number = (n: number | null | undefined) => (n == null ? NONE : n.toLocaleString('en-US', twoDecimals));

/** $1,234.50, or −$1,234.50 */
export const dollars = (n: number | null | undefined) =>
  n == null ? NONE : `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', twoDecimals)}`;

/** Always shows the direction: +$12.00 or −$12.00 */
export const signedDollars = (n: number | null | undefined) =>
  n == null ? NONE : `${n > 0 ? '+' : ''}${dollars(n)}`;

/** 0.1234 becomes 12.34% */
export const percent = (fraction: number | null | undefined, decimals = 2) =>
  fraction == null ? NONE : `${fraction < 0 ? '−' : ''}${Math.abs(fraction * 100).toFixed(decimals)}%`;

export const signedPercent = (fraction: number | null | undefined) =>
  fraction == null ? NONE : `${fraction > 0 ? '+' : ''}${percent(fraction)}`;

export const gainColor = (n: number | null | undefined) =>
  !n ? '' : n > 0 ? 'text-green-400' : 'text-red-400';

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
