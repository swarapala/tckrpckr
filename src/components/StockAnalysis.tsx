import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import StockChart, { type ChartLines } from './StockChart';
import CompanyFigures from './CompanyFigures';
import StockSummary from './StockSummary';
import { fetchStockData, fetchStockQuote, ApiError } from '../services/api';

interface StockAnalysisProps {
  ticker: string;
  onTickerChange: (ticker: string) => void;
}

const money = (n: number | null | undefined) => (n != null ? n.toFixed(2) : '—');
const millions = (n: number | null | undefined) => (n != null ? `${(n / 1e6).toFixed(2)}M` : '—');

const StockAnalysis: React.FC<StockAnalysisProps> = ({ ticker }) => {
  const [timeRange, setTimeRange] = useState('1M');
  const [chartLines, setChartLines] = useState<ChartLines>({ bollinger: false, averages: true });

  const { data: quote, isLoading: quoteLoading, error: quoteError } = useQuery({
    queryKey: ['quote', ticker],
    queryFn: () => fetchStockQuote(ticker),
    refetchInterval: 30000,
    retry: (count, err) => (err as ApiError).status !== 404 && (err as ApiError).status !== 400 && count < 2,
  });

  const { data: historicalData, isLoading: dataLoading, isPlaceholderData: changingRange, error: historyError } = useQuery({
    queryKey: ['historical', ticker, timeRange],
    queryFn: () => fetchStockData(ticker, timeRange),
    enabled: !!quote,
    // Keep this stock's chart up while another time range loads
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === ticker ? previous : undefined),
  });

  const timeRanges = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y'];
  const isPositive = (quote?.change ?? 0) >= 0;
  const changePercent = quote?.changePercent != null ? (quote.changePercent * 100).toFixed(2) : null;

  const metrics = [
    { label: 'Previous close', value: money(quote?.previousClose) },
    { label: "Today's volume", value: millions(quote?.volume) },
    { label: 'Avg daily volume', value: millions(quote?.avgVolume) },
    { label: '52-week high', value: money(quote?.fiftyTwoWeekHigh) },
    { label: '52-week low', value: money(quote?.fiftyTwoWeekLow) },
  ];

  if (quoteError) {
    const err = quoteError as ApiError;
    const notFound = err.status === 404 || err.status === 400;
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="bg-black border border-white/10 rounded-xl p-8 max-w-md">
          <div className="section-label mb-2">{notFound ? 'Not found' : 'Data unavailable'}</div>
          <h2 className="text-[1.9rem] leading-tight mb-2">{ticker}</h2>
          <p className="text-white/75 mb-4">{err.message}</p>
          {notFound && (
            <ul className="text-white/75 space-y-1 border-t border-white/10 pt-4">
              <li>Check the ticker spelling.</li>
              <li>Try a well-known stock like AAPL, MSFT, JNJ or KO.</li>
              <li>Only US-listed stocks are covered.</li>
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (quoteLoading || (dataLoading && !historicalData)) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 mx-auto mb-4"></div>
          <p className="text-white/70">Loading {ticker}…</p>
        </div>
      </div>
    );
  }

  if (!quote || quote.price == null) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="bg-black border border-white/10 rounded-xl p-8 max-w-md">
          <div className="section-label mb-2">No price available</div>
          <p className="text-white/75">
            There's no recent trading data for <span className="text-white">{ticker}</span>.
          </p>
        </div>
      </div>
    );
  }

  // Where today's price sits between the 52-week low and high
  const lo = quote.fiftyTwoWeekLow;
  const hi = quote.fiftyTwoWeekHigh;
  const rangePos = lo != null && hi != null && hi > lo ? Math.min(1, Math.max(0, (quote.price - lo) / (hi - lo))) : null;

  return (
    <div className="space-y-6">
      {/* Stock header */}
      <div className="bg-black rounded-xl border border-white/10">
        <div className="flex flex-wrap items-start justify-between gap-4 p-4 md:p-6">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-medium">{ticker}</h2>
              {quote.exchange && (
                <span className="text-xs text-white/70 border border-white/15 rounded px-2 py-0.5">
                  {quote.exchange}
                </span>
              )}
            </div>
            <p className="text-white/75 mt-1">{quote.name}</p>
          </div>
          <div className="sm:text-right">
            <div className="figure text-4xl">{quote.price.toFixed(2)}</div>
            {quote.change != null && changePercent != null && (
              <div className={`mt-1 ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                {isPositive ? '+' : ''}
                {quote.change.toFixed(2)} ({isPositive ? '+' : ''}
                {changePercent}%) <span className="text-white/70">today</span>
              </div>
            )}
            {quote.asOf && (
              <div className="text-sm text-white/70 mt-1">
                Last trade{' '}
                {new Date(quote.asOf).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              </div>
            )}
          </div>
        </div>

        {/* Key figures */}
        <div className="md:grid md:grid-cols-3 lg:grid-cols-5 border-t border-white/10">
          {metrics.map((metric) => (
            <div key={metric.label} className="flex items-baseline justify-between md:block px-4 py-2.5 md:px-6 md:py-4 md:border-r border-b last:border-b-0 lg:border-b-0 border-white/10 md:last:border-r-0">
              <div className="section-label md:mb-1">{metric.label}</div>
              <div className="text-lg">{metric.value}</div>
            </div>
          ))}
        </div>

        {/* 52-week range */}
        {rangePos != null && (
          <div className="px-4 md:px-6 py-4 border-t border-white/10">
            <div className="flex items-center gap-4 text-sm">
              <span className="text-white/70 sm:w-20">{lo!.toFixed(2)}</span>
              <div className="relative flex-1 h-1.5 bg-white/10">
                <div className="absolute inset-y-0 left-0 bg-emerald-600/40" style={{ width: `${rangePos * 100}%` }} />
                <div
                  className="absolute -top-1.5 w-0.5 h-4 bg-white"
                  style={{ left: `calc(${rangePos * 100}% - 1px)` }}
                  title={`Today: ${quote.price.toFixed(2)}`}
                />
              </div>
              <span className="text-white/70 sm:w-20 text-right">{hi!.toFixed(2)}</span>
            </div>
            <div className="section-label mt-2 text-center">52-week range</div>
          </div>
        )}
      </div>

      {/* Chart */}
      <div className="bg-black rounded-xl border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-4 border-b border-white/10">
          <h3 className="section-label">Price chart</h3>
          <div className="w-full md:w-auto grid grid-cols-8 md:flex border border-white/15 rounded-lg overflow-hidden text-sm" role="group" aria-label="Time range">
            {timeRanges.map((range) => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                aria-pressed={timeRange === range}
                className={`px-0 md:px-3 py-2.5 md:py-1.5 border-r border-white/10 last:border-r-0 transition-colors ${
                  timeRange === range ? 'bg-emerald-700 text-onaccent' : 'text-white/70 hover:bg-white/5'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>
        <div className="p-4 md:p-6">
          {historyError ? (
            <p className="text-white/75 py-12 text-center">{(historyError as ApiError).message}</p>
          ) : (
            <div className={changingRange ? 'opacity-50' : ''} aria-busy={changingRange}>
              <StockChart data={historicalData || []} ticker={ticker} lines={chartLines} onLinesChange={setChartLines} />
            </div>
          )}
        </div>
      </div>

      <CompanyFigures ticker={ticker} price={quote.price} />
      <StockSummary key={ticker} ticker={ticker} />
    </div>
  );
};

export default StockAnalysis;
