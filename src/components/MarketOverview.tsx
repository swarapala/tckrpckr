import React from 'react';
import { useQuery, useQueries } from '@tanstack/react-query';
import { fetchQuotes, fetchMovers, fetchSectors, fetchStockData, ApiError } from '../services/api';
import Sparkline from './Sparkline';
import QuoteRow from './QuoteRow';

const INDEX_FUNDS = [
  { name: 'S&P 500', symbol: 'SPY' },
  { name: 'Dow Jones', symbol: 'DIA' },
  { name: 'Nasdaq 100', symbol: 'QQQ' },
  { name: 'Russell 2000', symbol: 'IWM' },
];

const MarketOverview: React.FC = () => {
  const indicesQuery = useQuery({
    queryKey: ['quotes', 'indices'],
    queryFn: () => fetchQuotes(INDEX_FUNDS.map((i) => i.symbol)),
    refetchInterval: 60000,
  });
  // Latest session's 5-minute prices for each index fund, drawn as sparklines
  const intraday = useQueries({
    queries: INDEX_FUNDS.map((fund) => ({
      queryKey: ['historical', fund.symbol, '1D'],
      queryFn: () => fetchStockData(fund.symbol, '1D'),
      refetchInterval: 5 * 60000,
    })),
  });
  const moversQuery = useQuery({ queryKey: ['movers'], queryFn: fetchMovers, refetchInterval: 5 * 60000 });
  const sectorsQuery = useQuery({ queryKey: ['sectors'], queryFn: fetchSectors, refetchInterval: 60000 });

  const loading = indicesQuery.isLoading;
  const indices = INDEX_FUNDS.map((fund, i) => {
    const q = indicesQuery.data?.find((d) => d.symbol === fund.symbol);
    return {
      ...fund,
      spark: (intraday[i].data || []).map((p) => p.close),
      price: q?.price ?? null,
      change: q?.change ?? 0,
      changePercent: (q?.changePercent ?? 0) * 100,
    };
  }).filter((i) => i.price != null);

  const topMovers = {
    gainers: (moversQuery.data?.gainers || []).slice(0, 5),
    losers: (moversQuery.data?.losers || []).slice(0, 5),
  };

  const sectorPerformance = sectorsQuery.data || [];
  const maxSectorMove = Math.max(1, ...sectorPerformance.map((s) => Math.abs(s.changePercent)));

  const errorText = (err: unknown) => (err as ApiError)?.message || 'Data unavailable right now.';

  return (
    <div className="space-y-6">
      {/* Major Indices */}
      <div>
        <h2 className="text-[1.9rem] leading-tight mb-4 flex items-center gap-3">
          Major indexes
          {loading && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-emerald-600"></div>}
        </h2>
        {indicesQuery.error && <p className="text-white/75 mb-4">{errorText(indicesQuery.error)}</p>}
        <p className="text-white/75 mb-4">Tracked with the index funds shown (prices are per fund share).</p>
        <div className="md:hidden bg-black border border-white/10">
          {indices.map((index) => (
            <QuoteRow
              key={index.symbol}
              title={index.name}
              subtitle={index.symbol}
              price={index.price}
              change={index.change}
              changePercent={index.changePercent}
              values={index.spark}
            />
          ))}
        </div>
        <div className="hidden md:grid bg-black border border-white/10 md:grid-cols-2 lg:grid-cols-4">
          {indices.map((index) => (
            <div
              key={index.symbol}
              className="border-white/10 border-b lg:border-b-0 lg:border-r last:border-r-0 pb-4"
            >
              <div className="px-5 pt-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm text-white/75">{index.name}</div>
                  <span className="text-xs text-white/70">{index.symbol}</span>
                </div>
                <div className="figure text-3xl">{index.price!.toFixed(2)}</div>
                <div className={`text-sm mt-1 ${index.change >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {index.change >= 0 ? '+' : ''}
                  {index.change.toFixed(2)} ({index.change >= 0 ? '+' : ''}
                  {index.changePercent.toFixed(2)}%)
                </div>
              </div>
              <div className="mt-3 px-5">
                <Sparkline values={index.spark} up={index.change >= 0} height={44} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Top Movers. The server leaves out stocks under $5 and warrants. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gainers */}
        <div className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
          <h3 className="section-label mb-3">
            Top gainers <span className="text-sm text-white/70">over $5</span>
          </h3>
          <div>
            {moversQuery.error && <p className="text-white/75">{errorText(moversQuery.error)}</p>}
            {!moversQuery.error && !moversQuery.isLoading && topMovers.gainers.length === 0 && (
              <p className="text-white/75">No data yet today.</p>
            )}
            {topMovers.gainers.map((stock) => (
              <div
                key={stock.symbol}
                className="flex items-center justify-between py-2.5 border-b border-white/10 last:border-b-0"
              >
                <div>
                  <div className="font-medium">{stock.symbol}</div>
                </div>
                <div className="text-right md:flex items-baseline gap-4">
                  <div>{stock.price.toFixed(2)}</div>
                  <div className="text-green-400 text-sm md:text-base font-medium md:min-w-[11rem] text-right whitespace-nowrap">
                    +{stock.change.toFixed(2)} (+{stock.changePercent.toFixed(2)}%)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Losers */}
        <div className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
          <h3 className="section-label mb-3">
            Top losers <span className="text-sm text-white/70">over $5</span>
          </h3>
          <div>
            {moversQuery.error && <p className="text-white/75">{errorText(moversQuery.error)}</p>}
            {!moversQuery.error && !moversQuery.isLoading && topMovers.losers.length === 0 && (
              <p className="text-white/75">No data yet today.</p>
            )}
            {topMovers.losers.map((stock) => (
              <div
                key={stock.symbol}
                className="flex items-center justify-between py-2.5 border-b border-white/10 last:border-b-0"
              >
                <div>
                  <div className="font-medium">{stock.symbol}</div>
                </div>
                <div className="text-right md:flex items-baseline gap-4">
                  <div>{stock.price.toFixed(2)}</div>
                  <div className="text-red-400 text-sm md:text-base font-medium md:min-w-[11rem] text-right whitespace-nowrap">
                    {stock.change.toFixed(2)} ({stock.changePercent.toFixed(2)}%)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sector Performance */}
      <div className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
        <h3 className="section-label mb-3">
          Sector performance
        </h3>
        <p className="text-white/75 mb-4">Today's change for each S&amp;P sector fund.</p>
        {sectorsQuery.error && <p className="text-white/75">{errorText(sectorsQuery.error)}</p>}
        <div className="space-y-3.5">
          {sectorPerformance.map((sector) => (
            <div key={sector.symbol}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium">{sector.name} <span className="text-sm text-white/70 ml-1">{sector.symbol}</span></span>
                <span
                  className={`text-sm ${
                    sector.changePercent >= 0 ? 'text-green-400' : 'text-red-400'
                  }`}
                >
                  {sector.changePercent >= 0 ? '+' : ''}
                  {sector.changePercent.toFixed(2)}%
                </span>
              </div>
              <div className="relative w-full bg-white/5 h-1.5">
                <div
                  className={`absolute h-1.5 ${sector.changePercent >= 0 ? 'bg-green-400' : 'bg-red-400'} transition-all duration-500`}
                  style={{
                    width: `${(Math.abs(sector.changePercent) / maxSectorMove) * 50}%`,
                    left: sector.changePercent >= 0 ? '50%' : `${50 - (Math.abs(sector.changePercent) / maxSectorMove) * 50}%`,
                  }}
                ></div>
                <div className="absolute left-1/2 -top-1 w-px h-3.5 bg-white/30"></div>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default MarketOverview;