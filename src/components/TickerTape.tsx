import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchQuotes } from '../services/api';

const TAPE_SYMBOLS = ['SPY', 'DIA', 'QQQ', 'IWM', 'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'BRK.B', 'JPM', 'XOM', 'JNJ'];

/** Strip of prices across the top of the app. Stays still; swipe or scroll sideways for more. */
const TickerTape: React.FC<{ onSelect: (symbol: string) => void }> = ({ onSelect }) => {
  const { data } = useQuery({
    queryKey: ['quotes', 'tape'],
    queryFn: () => fetchQuotes(TAPE_SYMBOLS),
    refetchInterval: 60000,
  });

  const items = (data || []).filter((q) => q.price != null);
  if (items.length === 0) return null;

  return (
    <div className="tape overflow-x-auto border-b border-white/10 bg-chrome text-sm" aria-label="Market prices">
      <div className="flex w-max px-2 py-1.5">
        {items.map((q) => {
          const pct = (q.changePercent ?? 0) * 100;
          const up = pct >= 0;
          return (
            <button
              key={q.symbol}
              type="button"
              onClick={() => onSelect(q.symbol)}
              className="flex items-center gap-2 px-4 border-r border-white/10 last:border-r-0 hover:bg-white/5 whitespace-nowrap"
            >
              <span className="font-semibold text-white">{q.symbol}</span>
              <span className="text-white/80">{q.price!.toFixed(2)}</span>
              <span className={up ? 'text-green-400' : 'text-red-400'}>
                {up ? '+' : '−'}
                {Math.abs(pct).toFixed(2)}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default TickerTape;
