import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { getShareHoldings, getOptionPositions } from '../services/optionPositions';
import { getWatchlists } from '../services/watchlist';

export type StartPage = 'portfolio' | 'watchlist' | 'chat';

const STEPS: { page: StartPage; title: string; text: string }[] = [
  { page: 'portfolio', title: 'Add what you own', text: "Type in your stocks or import your broker's file, and see what they're worth." },
  { page: 'watchlist', title: 'Follow a stock', text: "Keep an eye on the price of stocks you're interested in." },
  { page: 'chat', title: 'Ask a question', text: 'Get a plain-English answer about a company or an investing term.' },
];

/** First steps for someone new. Shown until they have saved a position, an option or a watchlist stock. */
const GettingStarted: React.FC<{ onOpen: (page: StartPage) => void }> = ({ onOpen }) => {
  const { user } = useAuth();
  const { data: isNew } = useQuery({
    queryKey: ['is-new', user?.id],
    queryFn: async () => {
      const [shares, options, watchlists] = await Promise.all([
        getShareHoldings(user!.id),
        getOptionPositions(),
        getWatchlists(),
      ]);
      return !shares.length && !options.length && !watchlists.some((w) => w.tickers?.length);
    },
    enabled: !!user,
    retry: false,
  });

  if (!isNew) return null;

  return (
    <section className="mb-8">
      <h2 className="text-[1.9rem] leading-tight mb-4">Welcome. Where would you like to start?</h2>
      <div className="grid md:grid-cols-3 gap-4">
        {STEPS.map((step) => (
          <button
            key={step.page}
            onClick={() => onOpen(step.page)}
            className="flex flex-col justify-start text-left bg-black border border-white/10 hover:border-emerald-600 p-5 transition-colors"
          >
            <span className="block text-lg font-semibold text-emerald-400 underline mb-1">{step.title}</span>
            <span className="text-white/75">{step.text}</span>
          </button>
        ))}
      </div>
    </section>
  );
};

export default GettingStarted;
