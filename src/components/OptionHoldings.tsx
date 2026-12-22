import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import { OptionForm, CloseOptionForm } from './OptionForm';
import { Sort, SortHeader, SortMenu, sortRows } from './SortableTable';
import { deleteOption } from '../services/optionPositions';
import {
  closedGain, contractSymbol, daysUntil, formatDate, inTheMoney, isExpired, nearTheMoney,
  openGain, OptionPosition, OptionPrice, TickerSummary,
} from '../lib/options';
import { dollars, gainColor, NONE, number, plural, signedDollars } from '../lib/format';
import { useWideScreen } from '../lib/useWideScreen';

type ColumnKey =
  | 'ticker' | 'shares' | 'putsSold' | 'putsBought' | 'callsSold' | 'callsBought'
  | 'coveredCallsLeft' | 'inMoney' | 'nearMoney' | 'dayGain' | 'totalGain' | 'realized';

const COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: 'ticker', label: 'Ticker' },
  { key: 'shares', label: 'Shares' },
  { key: 'putsSold', label: 'Puts sold' },
  { key: 'putsBought', label: 'Puts bought' },
  { key: 'callsSold', label: 'Calls sold' },
  { key: 'callsBought', label: 'Calls bought' },
  { key: 'coveredCallsLeft', label: 'Covered calls left' },
  { key: 'inMoney', label: 'In the money' },
  { key: 'nearMoney', label: 'Near the money' },
  { key: 'dayGain', label: '1-day' },
  { key: 'totalGain', label: 'Total' },
  { key: 'realized', label: 'Realized' },
];
const GAIN_COLUMNS = new Set<ColumnKey>(['dayGain', 'totalGain', 'realized']);

interface OptionHoldingsProps {
  summaries: TickerSummary[];
  optionPrices: Map<string, OptionPrice>;
  /** False until the database table exists */
  canSave: boolean;
  onAdd: () => void;
  onChanged: () => void;
}

/** The user's shares and options, one line per stock, opening to the options themselves. */
const OptionHoldings: React.FC<OptionHoldingsProps> = ({ summaries, optionPrices, canSave, onAdd, onChanged }) => {
  const id = useId();
  const wide = useWideScreen();
  const [sort, setSort] = useState<Sort<ColumnKey>>({ key: 'ticker', descending: false });
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<OptionPosition | null>(null);
  const [closing, setClosing] = useState<OptionPosition | null>(null);
  const [deleting, setDeleting] = useState<OptionPosition | null>(null);

  const rows = sortRows(summaries, (s) => s[sort.key], sort.descending);
  const expired = summaries.flatMap((s) => s.expired);
  const hasOptions = (s: TickerSummary) => s.active.length + s.expired.length + s.closed.length > 0;

  // Totals add up the stocks whose figure is known, and say how many are left out
  const total = (key: 'dayGain' | 'totalGain' | 'realized') => {
    const known = summaries.filter((s) => s[key] != null);
    return { value: known.length ? known.reduce((sum, s) => sum + s[key]!, 0) : null, missing: summaries.length - known.length };
  };
  const totals = [
    { label: '1-day gain / loss', ...total('dayGain') },
    { label: 'Total gain / loss', ...total('totalGain') },
    { label: 'Realized on options', ...total('realized') },
  ];

  const show = (s: TickerSummary, key: ColumnKey) => {
    if (key === 'ticker') return s.ticker;
    if (GAIN_COLUMNS.has(key)) return signedDollars(s[key] as number | null);
    if (key === 'coveredCallsLeft' && s.coveredCallsLeft < 0) return `0 (${-s.coveredCallsLeft} not covered)`;
    return s[key]?.toLocaleString('en-US') ?? NONE;
  };
  const color = (s: TickerSummary, key: ColumnKey) =>
    GAIN_COLUMNS.has(key) ? gainColor(s[key] as number | null) : key === 'coveredCallsLeft' && s.coveredCallsLeft < 0 ? 'text-red-400' : '';

  const toggle = (ticker: string) => {
    const next = new Set(open);
    if (!next.delete(ticker)) next.add(ticker);
    setOpen(next);
  };

  const status = (o: OptionPosition, price: number | null) => {
    if (isExpired(o)) return 'Expired. Close it to record how it ended.';
    if (price == null) return 'No stock price';
    const place = inTheMoney(o.type, o.strike, price) ? 'In the money' : 'Out of the money';
    return nearTheMoney(o.strike, price) ? `${place}, within 1% of the strike` : place;
  };
  const describe = (o: OptionPosition) =>
    `${o.side === 'sold' ? 'Sold' : 'Bought'} ${plural(o.contracts, o.type)} at ${number(o.strike)}`;

  const details = (s: TickerSummary) => {
    const action = 'px-3 py-2.5 md:py-1.5 border border-white/30 hover:bg-white/5';
    return (
      <div className="p-4 space-y-4">
        {[...s.expired, ...s.active].map((o) => {
          const quote = optionPrices.get(contractSymbol(o));
          const profit = isExpired(o) ? null : openGain(o, quote);
          const days = daysUntil(o.expiry);
          return (
            <div key={o.id} className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-white/10 pb-4 last:border-b-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-semibold">{describe(o)}</p>
                <p className="text-sm text-white/75">
                  {isExpired(o) ? 'Expired' : 'Expires'} {formatDate(o.expiry)}
                  {!isExpired(o) && ` (${days === 0 ? 'today' : plural(days, 'day')})`}
                </p>
                <p className={`text-sm ${isExpired(o) ? 'text-red-400' : 'text-white/75'}`}>{status(o, s.price)}</p>
              </div>
              <div className="md:text-right">
                {profit != null && <p className={gainColor(profit)}>{signedDollars(profit)}</p>}
                <p className="text-sm text-white/75">
                  {dollars(o.premium)} per share{!isExpired(o) && (quote?.price != null ? `, now ${dollars(quote.price)}` : ', no current price')}
                </p>
                <div className="flex gap-2 mt-2 text-sm md:justify-end">
                  <button onClick={() => setClosing(o)} aria-label={`Close: ${describe(o)}`} className={action}>Close</button>
                  <button onClick={() => setEditing(o)} aria-label={`Edit: ${describe(o)}`} className={action}>Edit</button>
                  <button onClick={() => setDeleting(o)} aria-label={`Delete: ${describe(o)}`} className={`${action} text-red-400`}>Delete</button>
                </div>
              </div>
            </div>
          );
        })}
        {s.closed.length > 0 && (
          <div>
            <p className="section-label mb-1">Closed</p>
            <ul>
              {sortRows(s.closed, (o) => o.closedOn, true).map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
                  <span className="text-sm">
                    {describe(o)}, closed {formatDate(o.closedOn!)} at {dollars(o.closePrice)}
                  </span>
                  <span className="flex items-center gap-3 ml-auto">
                    <span className={gainColor(closedGain(o))}>{signedDollars(closedGain(o))}</span>
                    <button onClick={() => setDeleting(o)} aria-label={`Delete closed: ${describe(o)}`} className="py-2 text-sm text-red-400 underline">Delete</button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  if (!summaries.length) {
    return (
      <div className="border border-white/10 px-6 py-12 text-center">
        <h3 className="text-xl mb-2">Add your first option</h3>
        <p className="text-white/75 mb-6">Enter the puts and calls you've bought or sold to follow them here. Shares come from your Portfolio page.</p>
        {canSave && (
          <button onClick={onAdd} className="bg-emerald-700 hover:bg-emerald-800 text-onaccent px-5 py-2.5 inline-flex items-center gap-2">
            <Plus size={18} /> Add option
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {expired.length > 0 && (
        <p className="border border-red-400 p-4">
          {plural(expired.length, 'option has', 'options have')} expired ({[...new Set(expired.map((o) => o.ticker))].join(', ')}). Open the stock below
          and choose Close to record how it ended. Until then, that stock has no total.
        </p>
      )}

      <div className="border border-white/10 grid xl:grid-cols-3 divide-y xl:divide-y-0 xl:divide-x divide-white/10">
        {totals.map((t) => (
          <div key={t.label} className="px-4 py-3 xl:px-6 xl:py-5 flex items-baseline justify-between gap-3 xl:block">
            <div className="section-label xl:mb-1">{t.label}</div>
            <div className="text-right xl:text-left">
              <div className={`figure text-xl xl:text-2xl ${gainColor(t.value)}`}>{signedDollars(t.value)}</div>
              {t.missing > 0 && <div className="text-sm text-white/75">{plural(t.missing, 'stock')} left out</div>}
            </div>
          </div>
        ))}
      </div>

      {wide ? (
        <div className="border border-white/10 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10 align-bottom">
                {COLUMNS.map((c) => (
                  <SortHeader key={c.key} column={c.key} label={c.label} sort={sort} onSort={setSort} align={c.key === 'ticker' ? 'left' : 'right'} />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <React.Fragment key={s.ticker}>
                  <tr className="border-b border-white/10 text-right hover:bg-white/5">
                    {COLUMNS.map((c) =>
                      c.key === 'ticker' ? (
                        <td key={c.key} className="text-left">
                          {hasOptions(s) ? (
                            <button onClick={() => toggle(s.ticker)} aria-expanded={open.has(s.ticker)} aria-label={`Your ${s.ticker} options`} className="flex items-center gap-2 px-3 py-3 font-semibold">
                              {open.has(s.ticker) ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                              {s.ticker}
                            </button>
                          ) : (
                            <span className="block pl-[2.375rem] py-3 font-semibold">{s.ticker}</span>
                          )}
                        </td>
                      ) : (
                        <td key={c.key} className={`px-3 py-3 ${GAIN_COLUMNS.has(c.key) ? 'whitespace-nowrap' : ''} ${color(s, c.key)}`}>{show(s, c.key)}</td>
                      )
                    )}
                  </tr>
                  {open.has(s.ticker) && (
                    <tr className="border-b border-white/10">
                      <td colSpan={COLUMNS.length} className="border-l-2 border-emerald-600">{details(s)}</td>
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
            {rows.map((s) => (
              <li key={s.ticker}>
                <div className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-lg font-semibold">{s.ticker}</span>
                    <span className={`figure text-xl ${gainColor(s.totalGain)}`}>{signedDollars(s.totalGain)}</span>
                  </div>
                  <dl className="mt-1 text-sm md:grid md:grid-cols-2 md:gap-x-8">
                    {COLUMNS.filter((c) => c.key !== 'ticker' && c.key !== 'totalGain').map((c) => (
                      <div key={c.key} className="flex justify-between gap-2">
                        <dt className="text-white/70">{c.label}</dt>
                        <dd className={`text-right ${color(s, c.key)}`}>{show(s, c.key)}</dd>
                      </div>
                    ))}
                  </dl>
                  {hasOptions(s) && (
                    <button onClick={() => toggle(s.ticker)} aria-expanded={open.has(s.ticker)} aria-label={`${open.has(s.ticker) ? 'Hide' : 'Show'} your ${s.ticker} options`} className="mt-3 w-full border border-white/30 py-2.5">
                      {open.has(s.ticker) ? 'Hide your options' : 'Show your options'}
                    </button>
                  )}
                </div>
                {open.has(s.ticker) && <div className="border-t border-white/10">{details(s)}</div>}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="text-sm text-white/75">
        Counts are contracts. Covered calls left is your shares ÷ 100, minus calls you've sold. Total is shares and options you
        still hold plus realized gains. Realized covers options you've closed; sold shares aren't recorded. 1-day is blank when
        an option didn't trade the day before.
      </p>

      {editing && <OptionForm editing={editing} onClose={() => setEditing(null)} onSaved={onChanged} />}
      {closing && <CloseOptionForm option={closing} onClose={() => setClosing(null)} onSaved={onChanged} />}
      {deleting && (
        <ConfirmDialog
          title={`Delete this ${deleting.ticker} option?`}
          confirmLabel="Delete"
          busyLabel="Deleting…"
          onConfirm={async () => {
            if (!(await deleteOption(deleting.id))) return "The option couldn't be deleted. Please try again.";
            onChanged();
            return null;
          }}
          onClose={() => setDeleting(null)}
        >
          <p>
            {describe(deleting)}, {deleting.closedOn ? 'and its realized gain or loss, ' : ''}will be removed. This can't be undone.
            {!deleting.closedOn && ' If the option has ended, choose Close instead to keep the result.'}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
};

export default OptionHoldings;
