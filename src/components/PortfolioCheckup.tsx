import React, { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Position } from '../services/portfolio';
import { fetchCompanies, MAX_COMPANIES, ApiError } from '../services/api';
import {
  holdingShares,
  industryShares,
  dividendIncome,
  observations,
  Share,
  LARGE_POSITION,
  LARGE_INDUSTRY,
} from '../lib/checkup';

const dollars = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

const Bars: React.FC<{ shares: Share[] }> = ({ shares }) => (
  <ul className="space-y-3">
    {shares.map((s) => (
      <li key={s.name}>
        <div className="flex items-baseline justify-between gap-3">
          <span>{s.name}</span>
          <span className="shrink-0 text-white/75">{(s.weight * 100).toFixed(1)}%</span>
        </div>
        <div className="h-1.5 bg-white/10 mt-1.5" aria-hidden="true">
          <div className="h-full bg-emerald-600" style={{ width: `${s.weight * 100}%` }} />
        </div>
      </li>
    ))}
  </ul>
);

/** How the portfolio is spread out, and the dividends it may pay. Information only, no advice. */
const PortfolioCheckup: React.FC<{ positions: Position[] }> = ({ positions }) => {
  // Industries and dividends are looked up only when asked for, because the free data plan allows few lookups
  const [asked, setAsked] = useState(false);
  const holdings = holdingShares(positions);
  const symbols = holdings.slice(0, MAX_COMPANIES).map((h) => h.name).sort();

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['companies', symbols.join(',')],
    queryFn: () => fetchCompanies(symbols),
    enabled: asked && symbols.length > 0,
    staleTime: 60 * 60 * 1000,
    retry: false,
    placeholderData: keepPreviousData,
  });

  if (holdings.length === 0) return null;

  const priced = positions.filter((p) => p.currentPrice != null);
  const total = holdings.reduce((sum, h) => sum + h.value, 0);
  const industries = data ? industryShares(holdings, data.companies) : null;
  const income = data ? dividendIncome(priced, data.companies) : null;
  const notes = observations(holdings, industries);
  const top = holdings.slice(0, 5);

  return (
    <div className="bg-black rounded-xl border border-white/10">
      <div className="px-4 md:px-6 py-4 border-b border-white/10">
        <h3 className="section-label">Portfolio check-up</h3>
      </div>

      <div className="grid lg:grid-cols-2 gap-px bg-white/10">
        <section className="bg-black px-4 md:px-6 py-5">
          <h4 className="font-medium mb-4">
            {holdings.length > 5 ? 'Five largest positions' : 'Your positions by size'}
          </h4>
          <Bars shares={top} />
          {holdings.length > 5 && (
            <p className="text-sm text-white/70 mt-4">
              Together they are {(top.reduce((sum, h) => sum + h.weight, 0) * 100).toFixed(0)}% of your portfolio. You hold{' '}
              {holdings.length} stocks and funds.
            </p>
          )}
        </section>

        <section className="bg-black px-4 md:px-6 py-5">
          <h4 className="font-medium mb-4">Industries and dividends</h4>
          {industries && income ? (
            <>
              <Bars shares={industries} />
              <div className="border-t border-white/10 mt-5 pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span>Dividends in a year</span>
                  <span className="figure text-xl">{income.payers.length ? `About ${dollars(income.total)}` : '—'}</span>
                </div>
                <p className="text-sm text-white/70 mt-1">
                  {income.payers.length > 0 &&
                    `${((income.total / total) * 100).toFixed(2)}% of your portfolio's value, at current dividend rates. Companies can change or stop them. `}
                  {income.unknown.length > 0 && `No dividend figure for ${income.unknown.join(', ')}, so not counted.`}
                </p>
              </div>
              {data!.missing.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <p className="text-sm text-white/75">
                    {data!.missing.join(', ')} couldn't be looked up just now. Wait a minute, then try again.
                  </p>
                  <button
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="border border-white/15 hover:bg-white/5 px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
                  >
                    {isFetching ? 'Checking…' : 'Try again'}
                  </button>
                </div>
              )}
              {holdings.length > MAX_COMPANIES && (
                <p className="text-sm text-white/70 mt-3">Only your {MAX_COMPANIES} largest positions were looked up.</p>
              )}
            </>
          ) : (
            <>
              <p className="text-white/80">See which industries your money is in and what your stocks may pay in dividends.</p>
              {error && !isFetching && (
                <p role="alert" className="text-red-400 mt-3">
                  {(error as ApiError).message}
                </p>
              )}
              <button
                onClick={() => (asked ? refetch() : setAsked(true))}
                disabled={isFetching}
                className="mt-4 bg-emerald-700 hover:bg-emerald-800 text-onaccent px-5 py-2.5 rounded-lg transition-colors disabled:opacity-60"
              >
                {isFetching ? 'Checking…' : 'Check industries and dividends'}
              </button>
            </>
          )}
        </section>
      </div>

      <section className="px-4 md:px-6 py-5 border-t border-white/10">
        <h4 className="font-medium mb-3">Worth knowing</h4>
        {notes.length > 0 ? (
          <ul className="list-disc ml-5 space-y-2 text-white/85">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : (
          <p className="text-white/85">
            No single position is {LARGE_POSITION * 100}% or more of your portfolio
            {industries && `, and no industry found is ${LARGE_INDUSTRY * 100}% or more`}.
          </p>
        )}
        <p className="text-sm text-white/70 mt-4">
          This points out positions of {LARGE_POSITION * 100}% or more and industries of {LARGE_INDUSTRY * 100}% or more, which
          are rules of thumb. One fund can hold many
          companies, so a large fund isn't the same as a large single stock. The check-up counts only what you've entered here,
          and it isn't financial advice.
        </p>
      </section>
    </div>
  );
};

export default PortfolioCheckup;
