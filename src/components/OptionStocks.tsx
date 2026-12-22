import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Quote } from '../services/api';
import { gainColor, number, plural, signedPercent } from '../lib/format';
import { useWideScreen } from '../lib/useWideScreen';
import OptionChain, { ChainFilters, DEFAULT_CHAIN_FILTERS } from './OptionChain';
import type { OptionFormStart } from './OptionForm';
import { Sort, SortHeader, SortMenu, sortRows } from './SortableTable';
import StockSearch from './StockSearch';

type NumberKey = 'price' | 'pe' | 'low' | 'high' | 'toLow' | 'toHigh' | 'yearReturn';
type ColumnKey = 'ticker' | NumberKey;

type Row = { ticker: string } & Record<NumberKey, number | null>;

const COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: 'ticker', label: 'Ticker' },
  { key: 'price', label: 'Price' },
  { key: 'pe', label: 'P/E' },
  { key: 'low', label: '52-week low' },
  { key: 'high', label: '52-week high' },
  { key: 'toLow', label: 'Price ÷ low' },
  { key: 'toHigh', label: 'Price ÷ high' },
  { key: 'yearReturn', label: '52-week return' },
];
const NUMBER_COLUMNS = COLUMNS.filter((c) => c.key !== 'ticker') as { key: NumberKey; label: string }[];

type Range = { min: string; max: string };

interface OptionStocksProps {
  tickers: string[];
  quotes: Map<string, Quote>;
  priceEarnings: Record<string, number | null>;
  peIncomplete: boolean;
  loading: boolean;
  onLookUp: (ticker: string) => void;
  /** Left out when options can't be saved */
  onAdd?: (start: OptionFormStart) => void;
  open: Set<string>;
  onOpen: (open: Set<string>) => void;
}

/** Each stock's price figures, opening to its option chain. */
const OptionStocks: React.FC<OptionStocksProps> = ({
  tickers, quotes, priceEarnings, peIncomplete, loading, onLookUp, onAdd, open, onOpen,
}) => {
  const id = useId();
  const wide = useWideScreen();
  const [sort, setSort] = useState<Sort<ColumnKey>>({ key: 'ticker', descending: false });
  const [showFilters, setShowFilters] = useState(false);
  const [tickerFilter, setTickerFilter] = useState('');
  const [ranges, setRanges] = useState<Partial<Record<NumberKey, Range>>>({});
  const [chainFilters, setChainFilters] = useState<ChainFilters>(DEFAULT_CHAIN_FILTERS);

  const rows: Row[] = tickers.map((ticker) => {
    const q = quotes.get(ticker);
    const price = q?.price ?? null;
    const low = q?.fiftyTwoWeekLow ?? null;
    const high = q?.fiftyTwoWeekHigh ?? null;
    return {
      ticker,
      price,
      pe: priceEarnings[ticker] ?? null,
      low,
      high,
      toLow: price != null && low ? price / low : null,
      toHigh: price != null && high ? price / high : null,
      yearReturn: q?.fiftyTwoWeekReturn ?? null,
    };
  });

  // The return is stored as a fraction but typed as a percentage
  const filterValue = (row: Row, key: NumberKey) =>
    key === 'yearReturn' && row[key] != null ? row[key]! * 100 : row[key];
  const activeRanges = Object.entries(ranges).filter(([, r]) => r.min !== '' || r.max !== '') as [NumberKey, Range][];
  const filterCount = activeRanges.length + (tickerFilter ? 1 : 0);
  const matching = rows.filter(
    (row) =>
      row.ticker.includes(tickerFilter.trim()) &&
      activeRanges.every(([key, r]) => {
        const value = filterValue(row, key);
        return value != null && (r.min === '' || value >= Number(r.min)) && (r.max === '' || value <= Number(r.max));
      })
  );
  const shown = sortRows(matching, (r) => r[sort.key], sort.descending);

  const toggle = (ticker: string) => {
    const next = new Set(open);
    if (!next.delete(ticker)) next.add(ticker);
    onOpen(next);
  };
  const show = (row: Row, key: NumberKey) => (key === 'yearReturn' ? signedPercent(row[key]) : number(row[key]));
  const color = (row: Row, key: NumberKey) => (key === 'yearReturn' ? gainColor(row[key]) : '');
  const chain = (ticker: string) => (
    <OptionChain ticker={ticker} filters={chainFilters} onFilters={setChainFilters} onAdd={onAdd} />
  );
  const field = 'w-full min-w-0 border rounded-lg px-3 py-2';

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-start gap-3">
        <div className="flex-1 min-w-0 max-w-xl">
          <StockSearch onSelect={onLookUp} />
        </div>
        {rows.length > 0 && (
          <button
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            className="border border-white/30 hover:bg-white/5 px-4 py-2.5"
          >
            {showFilters ? 'Hide filters' : filterCount ? `Filters (${filterCount} on)` : 'Filters'}
          </button>
        )}
      </div>

      {showFilters && (
        <div className="border border-white/10 p-4">
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div>
              <label htmlFor={`${id}-ticker`} className="block text-sm mb-1">Ticker</label>
              <input id={`${id}-ticker`} value={tickerFilter} onChange={(e) => setTickerFilter(e.target.value.toUpperCase())} autoComplete="off" placeholder="Any" className={field} />
            </div>
            {NUMBER_COLUMNS.map((c) => {
              const range = ranges[c.key] ?? { min: '', max: '' };
              const update = (changes: Partial<Range>) => setRanges({ ...ranges, [c.key]: { ...range, ...changes } });
              const label = c.key === 'yearReturn' ? `${c.label} (%)` : c.label;
              return (
                <fieldset key={c.key} className="min-w-0">
                  <legend className="text-sm mb-1">{label}</legend>
                  <div className="flex gap-2">
                    <input type="number" step="any" aria-label={`${label}, lowest`} placeholder="Lowest" value={range.min} onChange={(e) => update({ min: e.target.value })} className={field} />
                    <input type="number" step="any" aria-label={`${label}, highest`} placeholder="Highest" value={range.max} onChange={(e) => update({ max: e.target.value })} className={field} />
                  </div>
                </fieldset>
              );
            })}
          </div>
          {filterCount > 0 && (
            <button onClick={() => { setRanges({}); setTickerFilter(''); }} className="mt-4 border border-white/30 px-4 py-2">
              Clear filters
            </button>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="border border-white/10 px-6 py-12 text-center">
          <h3 className="text-xl mb-2">Look up a stock to see its options</h3>
          <p className="text-white/75">Stocks in your portfolio and watchlist also appear here.</p>
        </div>
      ) : loading ? (
        <p role="status" className="py-8 text-center text-white/75">Loading prices…</p>
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-white/75">No stocks match these filters.</p>
      ) : wide ? (
        <div className="border border-white/10 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10">
                {COLUMNS.map((c) => (
                  <SortHeader key={c.key} column={c.key} label={c.label} sort={sort} onSort={setSort} align={c.key === 'ticker' ? 'left' : 'right'} />
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <React.Fragment key={row.ticker}>
                  <tr className="border-b border-white/10 text-right hover:bg-white/5">
                    <td className="text-left">
                      <button onClick={() => toggle(row.ticker)} aria-expanded={open.has(row.ticker)} aria-label={`${row.ticker} options`} className="flex items-center gap-2 px-3 py-3 font-semibold">
                        {open.has(row.ticker) ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                        {row.ticker}
                      </button>
                    </td>
                    {NUMBER_COLUMNS.map((c) => (
                      <td key={c.key} className={`px-3 py-3 ${color(row, c.key)}`}>{show(row, c.key)}</td>
                    ))}
                  </tr>
                  {open.has(row.ticker) && (
                    <tr className="border-b border-white/10">
                      <td colSpan={COLUMNS.length} className="border-l-2 border-emerald-600">{chain(row.ticker)}</td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <SortMenu id={`${id}-sort`} columns={COLUMNS} sort={sort} onSort={setSort} />
          <ul className="border border-white/10 divide-y divide-white/10">
            {shown.map((row) => (
              <li key={row.ticker}>
                <div className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-lg font-semibold">{row.ticker}</span>
                    <span className="figure text-xl">{number(row.price)}</span>
                  </div>
                  <dl className="mt-1 text-sm md:grid md:grid-cols-2 md:gap-x-8">
                    {NUMBER_COLUMNS.filter((c) => c.key !== 'price').map((c) => (
                      <div key={c.key} className="flex justify-between gap-2">
                        <dt className="text-white/70">{c.label}</dt>
                        <dd className={color(row, c.key)}>{show(row, c.key)}</dd>
                      </div>
                    ))}
                  </dl>
                  <button onClick={() => toggle(row.ticker)} aria-expanded={open.has(row.ticker)} aria-label={`${open.has(row.ticker) ? 'Hide' : 'Show'} ${row.ticker} options`} className="mt-3 w-full border border-white/30 py-2.5">
                    {open.has(row.ticker) ? 'Hide options' : 'Show options'}
                  </button>
                </div>
                {open.has(row.ticker) && <div className="border-t border-white/10">{chain(row.ticker)}</div>}
              </li>
            ))}
          </ul>
        </>
      )}

      {shown.length > 0 && !loading && (
        <p className="text-sm text-white/75">
          {plural(shown.length, 'stock')} from your portfolio, your watchlist and what you've looked up. P/E is blank for
          funds and companies without a profit. 52-week return leaves out dividends.
          {peIncomplete && " Some P/E figures couldn't be loaded just now."}
        </p>
      )}
    </div>
  );
};

export default OptionStocks;
