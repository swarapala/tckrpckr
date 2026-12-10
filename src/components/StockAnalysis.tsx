import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, TrendingDown, Activity, DollarSign, BarChart2 } from 'lucide-react';
import StockChart from './StockChart';
import { fetchStockData, fetchStockQuote, ApiError } from '../services/api';

interface StockAnalysisProps {
  ticker: string;
  onTickerChange: (ticker: string) => void;
}

const StockAnalysis: React.FC<StockAnalysisProps> = ({ ticker }) => {
  const [timeRange, setTimeRange] = useState('1M');

  const { data: quote, isLoading: quoteLoading, error: quoteError } = useQuery({
    queryKey: ['quote', ticker],
    queryFn: () => fetchStockQuote(ticker),
    refetchInterval: 30000,
    retry: (count, err) => (err as ApiError).status !== 404 && (err as ApiError).status !== 400 && count < 2,
  });

  const { data: historicalData, isLoading: dataLoading, error: historyError } = useQuery({
    queryKey: ['historical', ticker, timeRange],
    queryFn: () => fetchStockData(ticker, timeRange),
    enabled: !!quote,
  });

  const timeRanges = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y'];
  const isPositive = (quote?.change ?? 0) >= 0;
  const changePercent = quote?.changePercent != null ? (quote.changePercent * 100).toFixed(2) : null;

  const metrics = [
    { label: 'Previous Close', value: quote?.previousClose != null ? `$${quote.previousClose.toFixed(2)}` : 'N/A', icon: DollarSign },
    { label: "Today's Volume", value: quote?.volume != null ? `${(quote.volume / 1e6).toFixed(2)}M` : 'N/A', icon: BarChart2 },
    { label: '52-Week High', value: quote?.fiftyTwoWeekHigh != null ? `$${quote.fiftyTwoWeekHigh.toFixed(2)}` : 'N/A', icon: TrendingUp },
    { label: '52-Week Low', value: quote?.fiftyTwoWeekLow != null ? `$${quote.fiftyTwoWeekLow.toFixed(2)}` : 'N/A', icon: TrendingDown },
    { label: 'Avg Daily Volume', value: quote?.avgVolume != null ? `${(quote.avgVolume / 1e6).toFixed(2)}M` : 'N/A', icon: Activity },
  ];

if (quoteError) {
  const err = quoteError as ApiError;
  const notFound = err.status === 404 || err.status === 400;
  return (
    <div className="flex items-center justify-center h-full">
      <div className="bg-black border border-white/10 rounded-2xl p-8 max-w-md text-center">
        <h2 className="text-2xl font-bold mb-2">{notFound ? 'Stock Not Found' : 'Data Unavailable'}</h2>
        <p className="text-white/75 mb-6">{err.message}</p>
        {notFound && (
          <div className="space-y-3 text-white/75 text-left bg-white/5 rounded-lg p-4">
            <p><strong>Tips:</strong></p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Check the ticker symbol spelling</li>
              <li>Try major stocks like AAPL, MSFT, JNJ, KO</li>
              <li>Make sure it's a US-listed stock</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

if (quoteLoading || (dataLoading && !historicalData)) {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white mx-auto mb-4"></div>
        <p className="text-xl text-white/80">Loading {ticker} data...</p>
        <p className="text-sm text-white/65 mt-2">Fetching real-time stock information...</p>
      </div>
    </div>
  );
}

if (!quote || quote.price == null) {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="bg-black border border-white/10 rounded-2xl p-8 max-w-md text-center">
        <h2 className="text-2xl font-bold mb-2">No Price Available</h2>
        <p className="text-white/75">
          There's no recent trading data for <span className="text-green-400 font-semibold">{ticker}</span>.
        </p>
      </div>
    </div>
  );
}

  return (
    <div className="space-y-6">
      {/* Stock Header */}
      <div className="bg-black rounded-xl p-6 border border-white/10">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-4">
              <h2 className="text-3xl font-bold">{ticker}</h2>
              <span className="px-3 py-1 bg-white/5 rounded-full text-sm text-white/80">
                {quote.exchange}
              </span>
            </div>
            <p className="text-white/75 mt-1">{quote.name}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">${quote.price.toFixed(2)}</div>
            {quote.change != null && changePercent != null && (
              <div className={`flex items-center gap-2 justify-end mt-1 ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                {isPositive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                <span className="font-semibold">
                  {isPositive ? '+' : ''}{quote.change.toFixed(2)} ({isPositive ? '+' : ''}{changePercent}%) today
                </span>
              </div>
            )}
            {quote.asOf && (
              <div className="text-sm text-white/75 mt-1">
                Last trade {new Date(quote.asOf).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              </div>
            )}
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mt-6">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <div key={metric.label} className="bg-white/5 rounded-lg p-4">
                <div className="flex items-center gap-2 text-white/75 mb-2">
                  <Icon size={16} />
                  <span className="text-sm">{metric.label}</span>
                </div>
                <div className="text-lg font-semibold">{metric.value}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chart Section */}
      <div className="bg-black rounded-xl p-6 border border-white/10">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-semibold">Price Chart</h3>
          <div className="flex gap-2">
            {timeRanges.map((range) => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                  timeRange === range
                    ? 'bg-emerald-700 text-onaccent'
                    : 'bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>
        {historyError ? (
          <p className="text-white/75 py-12 text-center">{(historyError as ApiError).message}</p>
        ) : (
          <StockChart data={historicalData || []} ticker={ticker} />
        )}
      </div>
    </div>
  );
};

export default StockAnalysis;