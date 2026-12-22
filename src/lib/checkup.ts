import { Position } from '../services/portfolio';
import { CompanyBasics } from '../services/api';

/** Rules of thumb for what is pointed out, shown on the page */
export const LARGE_POSITION = 0.2;
export const LARGE_INDUSTRY = 0.4;

export interface Share {
  name: string;
  value: number;
  /** Fraction of the portfolio: 0.25 means 25% */
  weight: number;
}

const toShares = (values: Map<string, number>): Share[] => {
  const total = [...values.values()].reduce((sum, v) => sum + v, 0);
  return [...values]
    .map(([name, value]) => ({ name, value, weight: total > 0 ? value / total : 0 }))
    .sort((a, b) => b.value - a.value);
};

const add = (values: Map<string, number>, name: string, value: number) => values.set(name, (values.get(name) ?? 0) + value);

/** Each stock's part of the portfolio, largest first. Positions without a price are left out. */
export function holdingShares(positions: Position[]): Share[] {
  const values = new Map<string, number>();
  for (const p of positions) {
    if (p.currentPrice != null) add(values, p.ticker, p.currentPrice * p.shares);
  }
  return toShares(values);
}

export const FUNDS = 'Funds and other';
export const UNKNOWN = 'Not checked';

/** Each industry's part of the portfolio. `companies` has no entry for stocks that couldn't be looked up. */
export function industryShares(holdings: Share[], companies: Record<string, CompanyBasics>): Share[] {
  const values = new Map<string, number>();
  for (const h of holdings) {
    const company = companies[h.name];
    add(values, company ? company.industry ?? FUNDS : UNKNOWN, h.value);
  }
  return toShares(values);
}

/** Expected yearly dividends, and the stocks with no dividend figure, which aren't in the total. */
export function dividendIncome(positions: Position[], companies: Record<string, CompanyBasics>) {
  const byTicker = new Map<string, number>();
  const unknown = new Set<string>();
  for (const p of positions) {
    const perShare = companies[p.ticker]?.dividendPerShare;
    if (perShare == null) unknown.add(p.ticker);
    else if (perShare > 0) add(byTicker, p.ticker, perShare * p.shares);
  }
  const payers = toShares(byTicker);
  return { total: payers.reduce((sum, p) => sum + p.value, 0), payers, unknown: [...unknown] };
}

const percent = (weight: number) => `${Math.round(weight * 100)}%`;

/** Plain statements about concentration. They describe the portfolio and never say what to do. */
export function observations(holdings: Share[], industries: Share[] | null): string[] {
  const notes = holdings
    .filter((h) => h.weight >= LARGE_POSITION && holdings.length > 1)
    .map((h) => `${h.name} is ${percent(h.weight)} of your portfolio, so its ups and downs affect your total more than any smaller position.`);
  if (holdings.length === 1) notes.push(`Everything here is in ${holdings[0].name}, so your total moves exactly as it does.`);
  for (const i of industries ?? []) {
    if (i.weight >= LARGE_INDUSTRY && i.name !== FUNDS && i.name !== UNKNOWN && holdings.length > 1) {
      notes.push(`${percent(i.weight)} is in one industry, ${i.name}. Stocks in the same industry often rise and fall together.`);
    }
  }
  return notes;
}
