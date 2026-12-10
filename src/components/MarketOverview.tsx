import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, TrendingDown, Activity } from 'lucide-react';
import { fetchQuotes, fetchMovers, fetchSectors, ApiError } from '../services/api';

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
  const moversQuery = useQuery({ queryKey: ['movers'], queryFn: fetchMovers, refetchInterval: 5 * 60000 });
  const sectorsQuery = useQuery({ queryKey: ['sectors'], queryFn: fetchSectors, refetchInterval: 60000 });

  const loading = indicesQuery.isLoading;
  const indices = INDEX_FUNDS.map((fund) => {
    const q = indicesQuery.data?.find((d) => d.symbol === fund.symbol);
    return {
      ...fund,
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
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-3">
          Major Indices
          {loading && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-emerald-600"></div>}
        </h2>
        {indicesQuery.error && <p className="text-white/75 mb-4">{errorText(indicesQuery.error)}</p>}
        <p className="text-white/75 mb-4">Tracked with the index funds shown (prices are per fund share).</p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {indices.map((index) => (
            <div
              key={index.symbol}
              className="bg-black rounded-xl p-6 border border-white/10 hover:border-white/15 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm text-white/75">{index.name}</div>
                <span className="px-2 py-1 bg-white/5 rounded text-sm font-semibold">
                  {index.symbol}
                </span>
              </div>
              <div className="text-2xl font-bold mb-2">${index.price!.toFixed(2)}</div>
              <div
                className={`flex items-center gap-2 ${
                  index.change >= 0 ? 'text-green-400' : 'text-red-400'
                }`}
              >
                {index.change >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                <span className="font-semibold">
                  {index.change >= 0 ? '+' : ''}
                  {index.change.toFixed(2)} ({index.change >= 0 ? '+' : ''}
                  {index.changePercent.toFixed(2)}%)
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Top Movers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gainers */}
        <div className="bg-black rounded-xl p-6 border border-white/10">
          <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="text-green-400" />
            Top Gainers
          </h3>
          <div className="space-y-3">
            {moversQuery.error && <p className="text-white/75">{errorText(moversQuery.error)}</p>}
            {!moversQuery.error && !moversQuery.isLoading && topMovers.gainers.length === 0 && (
              <p className="text-white/75">No data yet today.</p>
            )}
            {topMovers.gainers.map((stock) => (
              <div
                key={stock.symbol}
                className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors"
              >
                <div>
                  <div className="font-semibold">{stock.symbol}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">${stock.price.toFixed(2)}</div>
                  <div className="text-sm text-green-400 font-semibold">
                    +{stock.change.toFixed(2)} (+{stock.changePercent.toFixed(2)}%)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Losers */}
        <div className="bg-black rounded-xl p-6 border border-white/10">
          <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <TrendingDown className="text-red-400" />
            Top Losers
          </h3>
          <div className="space-y-3">
            {moversQuery.error && <p className="text-white/75">{errorText(moversQuery.error)}</p>}
            {!moversQuery.error && !moversQuery.isLoading && topMovers.losers.length === 0 && (
              <p className="text-white/75">No data yet today.</p>
            )}
            {topMovers.losers.map((stock) => (
              <div
                key={stock.symbol}
                className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors"
              >
                <div>
                  <div className="font-semibold">{stock.symbol}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">${stock.price.toFixed(2)}</div>
                  <div className="text-sm text-red-400 font-semibold">
                    {stock.change.toFixed(2)} ({stock.changePercent.toFixed(2)}%)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sector Performance */}
      <div className="bg-black rounded-xl p-6 border border-white/10">
        <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
          <Activity className="text-white/80" />
          Sector Performance
        </h3>
        <p className="text-white/75 mb-4">Today's change for each S&amp;P sector fund.</p>
        {sectorsQuery.error && <p className="text-white/75">{errorText(sectorsQuery.error)}</p>}
        <div className="space-y-4">
          {sectorPerformance.map((sector) => (
            <div key={sector.symbol}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium">{sector.name} <span className="text-white/75">({sector.symbol})</span></span>
                <span
                  className={`text-sm font-semibold ${
                    sector.changePercent >= 0 ? 'text-green-400' : 'text-red-400'
                  }`}
                >
                  {sector.changePercent >= 0 ? '+' : ''}
                  {sector.changePercent.toFixed(2)}%
                </span>
              </div>
              <div className="relative w-full bg-white/5 rounded-full h-2">
                <div
                  className={`absolute h-2 rounded-full ${sector.changePercent >= 0 ? 'bg-emerald-500' : 'bg-red-400'} transition-all duration-500`}
                  style={{
                    width: `${(Math.abs(sector.changePercent) / maxSectorMove) * 50}%`,
                    left: sector.changePercent >= 0 ? '50%' : `${50 - (Math.abs(sector.changePercent) / maxSectorMove) * 50}%`,
                  }}
                ></div>
                <div className="absolute left-1/2 top-0 w-px h-2 bg-white/20"></div>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default MarketOverview;