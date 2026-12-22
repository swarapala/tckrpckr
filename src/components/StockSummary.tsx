import React from 'react';
import { useQuery } from '@tanstack/react-query';
import Markdown from './Markdown';
import { writeStockSummary, ApiError } from '../services/api';

/** Plain-English summary of one stock. Written only when asked for, because each one uses a question. */
const StockSummary: React.FC<{ ticker: string }> = ({ ticker }) => {
  // Kept for the visit, so coming back to the stock shows it again
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['summary', ticker],
    queryFn: () => writeStockSummary(ticker),
    enabled: false,
    retry: false,
    staleTime: Infinity,
    gcTime: 12 * 60 * 60 * 1000,
  });

  return (
    <div className="bg-black rounded-xl border border-white/10">
      <div className="px-4 md:px-6 py-4 border-b border-white/10">
        <h3 className="section-label">Summary</h3>
      </div>
      <div className="px-4 md:px-6 py-5">
        {data ? (
          <div className="max-w-3xl">
            <Markdown>{data.text}</Markdown>
            {data.sources.length > 0 && (
              <div className="mt-5 pt-4 border-t border-white/10">
                <h4 className="text-sm font-medium mb-1">Sources</h4>
                <ul className="text-sm">
                  {data.sources.map((s) => (
                    <li key={s.url}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block py-1.5 text-emerald-400 underline break-words"
                      >
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-sm text-white/70 mt-4">
              Written by Claude, an AI model, on{' '}
              {new Date(data.writtenAt).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.
              It can be wrong, so check important facts. For information only, not financial advice.
            </p>
          </div>
        ) : (
          <>
            <p className="text-white/80 max-w-2xl">
              What {ticker} does, how it's valued, its dividends, the main risks and recent news, in plain English.
            </p>
            {error && !isFetching && (
              <p role="alert" className="text-red-400 mt-3">
                {(error as ApiError).message}
              </p>
            )}
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="mt-4 bg-emerald-700 hover:bg-emerald-800 text-onaccent px-5 py-2.5 rounded-lg transition-colors disabled:opacity-60"
            >
              {isFetching ? 'Writing…' : 'Write the summary'}
            </button>
            <p className="text-sm text-white/70 mt-3" role="status">
              {isFetching
                ? 'Searching recent sources. This can take a minute or two.'
                : 'Takes a minute or two, and counts as one of your research assistant questions for the hour.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default StockSummary;
