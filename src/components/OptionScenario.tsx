import React from 'react';
import { OptionType, scenario, TickerSummary } from '../lib/options';
import { dollars, gainColor, signedDollars } from '../lib/format';

const CASES: { label: string; types: OptionType[] }[] = [
  { label: 'Now', types: [] },
  { label: 'All puts exercised', types: ['put'] },
  { label: 'All calls exercised', types: ['call'] },
  { label: 'Both exercised', types: ['put', 'call'] },
];

/** What the portfolio would be worth if the options were exercised at today's prices. */
const OptionScenario: React.FC<{ summaries: TickerSummary[] }> = ({ summaries }) => {
  const withOptions = summaries.filter((s) => s.active.length > 0);
  const unpriced = summaries.filter((s) => s.price == null).map((s) => s.ticker);

  if (!withOptions.length) {
    return (
      <div className="border border-white/10 px-6 py-12 text-center">
        <h3 className="text-xl mb-2">No open options yet</h3>
        <p className="text-white/75">Add your options, and this page shows what your portfolio would be worth if they were exercised.</p>
      </div>
    );
  }

  const results = CASES.map((c) => ({ ...c, ...scenario(summaries, c.types) }));
  const now = results[0].total;
  const cell = 'px-1.5 min-[360px]:px-2 md:px-4 py-3 text-right';

  return (
    <div className="space-y-6">
      <p className="text-white/80 max-w-3xl">
        Every option you hold open is counted, whether or not it's in the money. Shares change hands at the strike price and are
        then valued at today's price.
      </p>

      <div className="grid md:grid-cols-2 xl:grid-cols-4 border-t border-l border-white/10">
        {results.map((r) => (
          <section key={r.label} className="border-r border-b border-white/10 p-4 md:p-5">
            <h3 className="section-label !text-lg">{r.label}</h3>
            <div className="figure text-2xl mt-1">{dollars(r.total)}</div>
            <dl className="text-sm mt-3">
              <div className="flex justify-between gap-2">
                <dt className="text-white/70">Shares</dt>
                <dd>{dollars(r.sharesValue)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/70">{r.cash < 0 ? 'Cash you pay' : 'Cash you receive'}</dt>
                <dd>{dollars(Math.abs(r.cash))}</dd>
              </div>
              {r.types.length > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-white/70">Change</dt>
                  <dd className={gainColor(r.total - now)}>{signedDollars(r.total - now)}</dd>
                </div>
              )}
            </dl>
          </section>
        ))}
      </div>

      <div>
        <h3 className="section-label mb-3">Shares you would hold</h3>
        <div className="border border-white/10 overflow-x-auto">
          <table className="w-full text-sm max-[359px]:text-xs md:text-base">
            <thead>
              <tr className="border-b border-white/10 section-label align-bottom">
                <th className="px-1.5 min-[360px]:px-2 md:px-4 py-3 text-left font-medium">Ticker</th>
                <th className={`${cell} font-medium`}>Now</th>
                <th className={`${cell} font-medium`}>After puts</th>
                <th className={`${cell} font-medium`}>After calls</th>
                <th className={`${cell} font-medium`}>After both</th>
              </tr>
            </thead>
            <tbody>
              {withOptions.filter((s) => s.price != null).map((s) => (
                <tr key={s.ticker} className="border-b border-white/5 last:border-b-0">
                  <td className="px-1.5 min-[360px]:px-2 md:px-4 py-3 font-semibold">{s.ticker}</td>
                  {results.map((r) => {
                    const shares = r.sharesAfter.get(s.ticker)!;
                    return (
                      <td key={r.label} className={`${cell} ${shares < 0 ? 'text-red-400' : ''}`}>
                        {shares < 0 ? `${Math.abs(shares).toLocaleString('en-US')} short` : shares.toLocaleString('en-US')}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-sm text-white/75">
        Leaves out premiums already paid or received, your cash balance, fees and taxes. “Short” means you'd owe shares you don't
        own.{unpriced.length > 0 && ` Left out because there's no current price: ${unpriced.join(', ')}.`}
      </p>
    </div>
  );
};

export default OptionScenario;
