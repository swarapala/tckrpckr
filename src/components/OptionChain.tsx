import React, { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchExpirations, fetchOptionChain, ApiError, ChainContract } from '../services/api';
import {
  annualized,
  daysUntil,
  formatDate,
  inTheMoney,
  marketToday,
  OptionType,
  premiumReturn,
  SHARES_PER_CONTRACT,
} from '../lib/options';
import { dollars, NONE, number, percent, plural } from '../lib/format';
import { useWideScreen } from '../lib/useWideScreen';
import { Sort, SortHeader, SortMenu, sortRows } from './SortableTable';
import type { OptionFormStart } from './OptionForm';

/** Kept by the page, so the same choices apply to every stock that's opened. */
export interface ChainFilters {
  action: 'sell' | 'buy';
  type: OptionType;
  minDelta: string;
  maxDelta: string;
  /** Percent */
  minPremium: string;
}

export const DEFAULT_CHAIN_FILTERS: ChainFilters = {
  action: 'sell',
  type: 'put',
  minDelta: '',
  maxDelta: '',
  minPremium: '',
};

interface Row extends ChainContract {
  days: number;
  premium: number | null;
  rate: number | null;
  yearly: number | null;
}

type ColumnKey = 'strike' | 'expiry' | 'premium' | 'rate' | 'yearly' | 'delta' | 'iv';

/** Long chains start with the strikes around the current price */
const SHORT_LIST = 20;
const PREFERRED_DAYS = 30;
const DATE_RANGE = 'range';

interface OptionChainProps {
  ticker: string;
  filters: ChainFilters;
  onFilters: (filters: ChainFilters) => void;
  /** Opens the form with this contract filled in */
  onAdd?: (start: OptionFormStart) => void;
}

const OptionChain: React.FC<OptionChainProps> = ({ ticker, filters, onFilters, onAdd }) => {
  const id = useId();
  const wide = useWideScreen();
  const [chosenExpiry, setChosenExpiry] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<Sort<ColumnKey>>({ key: 'strike', descending: false });
  const [showAll, setShowAll] = useState(false);
  const { action, type } = filters;
  const selling = action === 'sell';

  const expirations = useQuery({
    queryKey: ['option-expirations', ticker],
    queryFn: () => fetchExpirations(ticker),
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
  const dates = expirations.data ?? [];
  // Start on the date closest to a month away
  const nearestToMonth = dates.reduce<string | null>(
    (best, d) =>
      best == null || Math.abs(daysUntil(d) - PREFERRED_DAYS) < Math.abs(daysUntil(best) - PREFERRED_DAYS) ? d : best,
    null
  );
  const expiry = chosenExpiry ?? nearestToMonth;
  const usingRange = expiry === DATE_RANGE;
  const start = usingRange ? from : expiry;
  const end = usingRange ? to : expiry;
  const rangeReady = !!start && !!end && start <= end;

  const chain = useQuery({
    queryKey: ['option-chain', ticker, type, start, end],
    queryFn: () => fetchOptionChain(ticker, type, start!, end!),
    enabled: rangeReady,
    staleTime: 60 * 1000,
    retry: 1,
  });
  const price = chain.data?.underlyingPrice ?? null;

  const today = marketToday();
  const rows: Row[] = (price == null ? [] : chain.data!.contracts).map((c) => {
    const days = daysUntil(c.expiry, today);
    // Selling usually gets the bid, and buying usually costs the ask
    const premium = selling ? c.bid : c.ask;
    const rate = premium != null ? premiumReturn(type, c.strike, price!, premium) : null;
    return { ...c, days, premium, rate, yearly: rate != null ? annualized(rate, days) : null };
  });

  // Alpaca leaves these out for some stocks, such as BRK.B, and on the day options expire
  const noDeltas = rows.length > 0 && rows.every((r) => r.delta == null);

  const limit = (text: string) => (text.trim() === '' || Number.isNaN(Number(text)) ? null : Number(text));
  const minDelta = limit(filters.minDelta);
  const maxDelta = limit(filters.maxDelta);
  const minPremium = limit(filters.minPremium);
  const matching = rows.filter((r) => {
    // Put deltas are negative; people think of them by size
    const delta = r.delta != null ? Math.abs(r.delta) : null;
    if (minDelta != null && (delta == null || delta < Math.abs(minDelta))) return false;
    if (maxDelta != null && (delta == null || delta > Math.abs(maxDelta))) return false;
    if (minPremium != null && (r.rate == null || r.rate * 100 < minPremium)) return false;
    return true;
  });
  const shortened = !showAll && matching.length > SHORT_LIST;
  const listed = shortened ? sortRows(matching, (r) => Math.abs(r.strike - price!), false).slice(0, SHORT_LIST) : matching;
  // Same strike on several dates: soonest first
  const shown = sortRows(sortRows(listed, (r) => r.expiry, false), (r) => (sort.key === 'delta' && r.delta != null ? Math.abs(r.delta) : r[sort.key]), sort.descending);

  const rateLabel = selling ? 'Return' : 'Cost %';
  const yearlyLabel = selling ? 'Return per year' : 'Cost per year';
  const columns: { key: ColumnKey; label: string }[] = [
    { key: 'strike', label: 'Strike' },
    ...(usingRange ? [{ key: 'expiry' as const, label: 'Expires' }] : []),
    { key: 'premium', label: selling ? 'You receive' : 'You pay' },
    { key: 'rate', label: rateLabel },
    { key: 'yearly', label: yearlyLabel },
    { key: 'delta', label: 'Delta' },
    { key: 'iv', label: 'IV' },
  ];
  const perContract = (r: Row) => (r.premium != null ? dollars(r.premium * SHARES_PER_CONTRACT) : NONE);
  const show = (r: Row, key: ColumnKey) => {
    switch (key) {
      case 'strike': return number(r.strike);
      case 'expiry': return formatDate(r.expiry);
      case 'premium': return perContract(r);
      case 'rate': return percent(r.rate);
      case 'yearly': return percent(r.yearly, 1);
      case 'delta': return r.delta != null ? r.delta.toFixed(2).replace('-', '−') : NONE;
      case 'iv': return percent(r.iv, 1);
    }
  };
  const add = (r: Row) =>
    onAdd?.({
      ticker,
      type,
      side: selling ? 'sold' : 'bought',
      strike: r.strike,
      expiry: r.expiry,
      premium: r.premium,
    });
  const describe = (r: Row) => `${ticker} ${number(r.strike)} ${type} expiring ${formatDate(r.expiry)}`;

  if (expirations.isPending) return <p className="p-4 text-white/75" role="status">Loading {ticker} options…</p>;
  if (expirations.isError) {
    return (
      <div className="p-4">
        <p role="alert" className="text-red-400">{(expirations.error as ApiError).message}</p>
        <button onClick={() => expirations.refetch()} className="mt-3 border border-white/30 px-4 py-2">Try again</button>
      </div>
    );
  }
  if (!dates.length) return <p className="p-4 text-white/75">{ticker} has no listed options.</p>;

  const choice = (selected: boolean) =>
    `flex-1 px-1 py-2 ${selected ? 'bg-emerald-700 text-onaccent' : 'hover:bg-white/5'}`;
  const field = 'w-full border rounded-lg px-3 py-2';
  const set = (changes: Partial<ChainFilters>) => onFilters({ ...filters, ...changes });

  return (
    <div className="p-4 space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 items-end">
        <div role="group" aria-label="Put or call" className="max-[359px]:col-span-2 flex border border-white/30">
          <button aria-pressed={type === 'put'} onClick={() => set({ type: 'put' })} className={choice(type === 'put')}>Puts</button>
          <button aria-pressed={type === 'call'} onClick={() => set({ type: 'call' })} className={choice(type === 'call')}>Calls</button>
        </div>
        <div role="group" aria-label="Sell or buy" className="max-[359px]:col-span-2 flex border border-white/30">
          <button aria-pressed={selling} onClick={() => set({ action: 'sell' })} className={choice(selling)}>Sell</button>
          <button aria-pressed={!selling} onClick={() => set({ action: 'buy' })} className={choice(!selling)}>Buy</button>
        </div>
        <div className="col-span-2">
          <label htmlFor={`${id}-expiry`} className="block text-sm mb-1">Expiration</label>
          <select
            id={`${id}-expiry`}
            value={expiry ?? ''}
            onChange={(e) => {
              if (e.target.value === DATE_RANGE && !from) {
                setFrom(dates[0]);
                setTo(nearestToMonth ?? dates[0]);
              }
              setChosenExpiry(e.target.value);
            }}
            className={field}
          >
            {dates.map((d) => (
              <option key={d} value={d}>{formatDate(d)} ({plural(daysUntil(d, today), 'day')})</option>
            ))}
            <option value={DATE_RANGE}>Between two dates…</option>
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-min-delta`} className="block text-sm mb-1">Delta from</label>
          <input id={`${id}-min-delta`} type="number" step="0.05" min="0" max="1" placeholder="0" value={filters.minDelta} onChange={(e) => set({ minDelta: e.target.value })} className={field} />
        </div>
        <div>
          <label htmlFor={`${id}-max-delta`} className="block text-sm mb-1">Delta to</label>
          <input id={`${id}-max-delta`} type="number" step="0.05" min="0" max="1" placeholder="1" value={filters.maxDelta} onChange={(e) => set({ maxDelta: e.target.value })} className={field} />
        </div>
        <div className="col-span-2 md:col-span-1">
          <label htmlFor={`${id}-min-premium`} className="block text-sm mb-1">Lowest {rateLabel.toLowerCase()}{selling ? ' (%)' : ''}</label>
          <input id={`${id}-min-premium`} type="number" step="0.1" min="0" placeholder="0" value={filters.minPremium} onChange={(e) => set({ minPremium: e.target.value })} className={field} />
        </div>
        {usingRange && (
          <>
            <div>
              <label htmlFor={`${id}-from`} className="block text-sm mb-1">Expires from</label>
              <input id={`${id}-from`} type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor={`${id}-to`} className="block text-sm mb-1">Expires by</label>
              <input id={`${id}-to`} type="date" min={from || today} value={to} onChange={(e) => setTo(e.target.value)} className={field} />
            </div>
          </>
        )}
      </div>

      {!rangeReady ? (
        <p className="text-white/75">Choose a start date and a later end date.</p>
      ) : chain.isPending ? (
        <p className="text-white/75" role="status">Loading prices…</p>
      ) : chain.isError ? (
        <div>
          <p role="alert" className="text-red-400">{(chain.error as ApiError).message}</p>
          <button onClick={() => chain.refetch()} className="mt-3 border border-white/30 px-4 py-2">Try again</button>
        </div>
      ) : price == null ? (
        <p className="text-white/75">{ticker} has no current price, so returns can't be worked out.</p>
      ) : matching.length === 0 ? (
        <p className="text-white/75">
          {noDeltas && (minDelta != null || maxDelta != null)
            ? `Delta isn't available for these ${ticker} options. Clear the delta filter to see them.`
            : rows.length ? 'No options match these filters.' : `No ${type}s are listed for ${usingRange ? 'these dates' : 'this date'}.`}
        </p>
      ) : (
        <>
          <p className="text-sm text-white/75">
            {ticker} is at {dollars(price)}. Amounts are for one contract (100 shares).{' '}
            {selling
              ? type === 'put'
                ? 'Return is what you receive ÷ the cash to buy the shares at the strike.'
                : 'Return is what you receive ÷ the value of the 100 shares you own.'
              : `Cost % is what you pay ÷ ${type === 'put' ? 'the strike price' : 'the share price'} for 100 shares.`}{' '}
            Shaded options are in the money.
            {noDeltas && " Delta and IV aren't available for these options."}
          </p>

          {wide ? (
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/10">
                  {columns.map((c) => (
                    <SortHeader key={c.key} column={c.key} label={c.label} sort={sort} onSort={setSort} />
                  ))}
                  {onAdd && <th><span className="sr-only">Add</span></th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.contract} className={`border-b border-white/5 text-right ${inTheMoney(type, r.strike, price) ? 'bg-white/5' : ''}`}>
                    {columns.map((c) => (
                      <td key={c.key} className={`px-3 py-2 ${c.key === 'strike' ? 'font-semibold' : ''}`}>{show(r, c.key)}</td>
                    ))}
                    {onAdd && <td className="px-3 py-1">
                      <button onClick={() => add(r)} aria-label={`Add ${describe(r)} to your options`} className="px-3 py-1 text-emerald-400 underline">
                        Add
                      </button>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <>
              <SortMenu id={`${id}-sort`} columns={columns} sort={sort} onSort={setSort} />
              <ul className="-mx-4 border-y border-white/10 divide-y divide-white/10">
                {shown.map((r) => (
                  <li key={r.contract} className={`px-4 py-3 ${inTheMoney(type, r.strike, price) ? 'bg-white/5' : ''}`}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{number(r.strike)} {type}</span>
                      <span>{selling ? 'Receive' : 'Pay'} {perContract(r)}</span>
                    </div>
                    <dl className="mt-1 text-sm">
                      {columns.filter((c) => c.key !== 'strike' && c.key !== 'premium').map((c) => (
                        <div key={c.key} className="flex justify-between gap-2">
                          <dt className="text-white/70">{c.label}</dt>
                          <dd>{show(r, c.key)}</dd>
                        </div>
                      ))}
                    </dl>
                    {onAdd && (
                      <button onClick={() => add(r)} aria-label={`Add ${describe(r)} to your options`} className="mt-2 w-full border border-white/30 py-2.5">
                        Add to your options
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-white/75">
            <span>
              {shortened ? `Showing the ${SHORT_LIST} nearest the current price.` : `${plural(matching.length, 'option')} shown.`} Strikes within
              50% of the price, about 15 minutes delayed.
              {chain.data.truncated && ' There were too many to load them all, so choose closer dates.'}
            </span>
            {matching.length > SHORT_LIST && (
              <button onClick={() => setShowAll(!showAll)} className="border border-white/30 px-4 py-2 text-white">
                {showAll ? 'Show fewer' : `Show all ${matching.length}`}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default OptionChain;
