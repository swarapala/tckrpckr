import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ApiError, checkTicker, fetchOptionQuotes, fetchPriceEarnings, fetchQuotes, MAX_PE_STOCKS } from '../services/api';
import { getOptionPositions, getShareHoldings, OptionsNotSetUp } from '../services/optionPositions';
import { getWatchlists } from '../services/watchlist';
import { contractSymbol, isActive, summarizeByTicker } from '../lib/options';
import { OptionForm, OptionFormStart } from './OptionForm';
import OptionHoldings from './OptionHoldings';
import OptionScenario from './OptionScenario';
import OptionStocks from './OptionStocks';

type Tab = 'stocks' | 'yours' | 'exercised';
const TABS: { id: Tab; label: string }[] = [
  { id: 'stocks', label: 'Find options' },
  { id: 'yours', label: 'Your options' },
  { id: 'exercised', label: 'If exercised' },
];

const MINUTE = 60 * 1000;

const Options: React.FC = () => {
  const { user } = useAuth();
  const userId = user!.id; // this page only shows when signed in
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('stocks');
  const [lookedUp, setLookedUp] = useState<string[]>([]);
  const [lookUpError, setLookUpError] = useState<string | null>(null);
  const [openChains, setOpenChains] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<OptionFormStart | null>(null);

  // The user's id is part of each key, so nothing carries over to someone else signing in on this browser
  const options = useQuery({
    queryKey: ['options', userId],
    queryFn: getOptionPositions,
    retry: (count, error) => !(error instanceof OptionsNotSetUp) && count < 1,
  });
  const holdings = useQuery({ queryKey: ['share-holdings', userId], queryFn: () => getShareHoldings(userId), retry: 1 });
  const watchlists = useQuery({ queryKey: ['watchlists', userId], queryFn: getWatchlists });
  const notSetUp = options.error instanceof OptionsNotSetUp;

  const upper = (list: string[]) => list.map((t) => t.toUpperCase());
  const own = upper([...(holdings.data ?? []), ...(options.data ?? [])].map((p) => p.ticker));
  const tickers = [...new Set([...lookedUp, ...own, ...upper((watchlists.data ?? []).flatMap((w) => w.tickers ?? []))])].sort();
  const listReady = !holdings.isPending && !options.isPending && !watchlists.isPending;

  const quotes = useQuery({
    queryKey: ['option-stocks', tickers],
    queryFn: () => fetchQuotes(tickers),
    enabled: listReady && tickers.length > 0,
    placeholderData: keepPreviousData,
    refetchInterval: MINUTE,
    retry: 1,
  });
  const peTickers = tickers.slice(0, MAX_PE_STOCKS);
  const pe = useQuery({
    queryKey: ['price-earnings', peTickers],
    queryFn: () => fetchPriceEarnings(peTickers),
    enabled: listReady && tickers.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60 * MINUTE,
    retry: 1,
  });
  const contracts = [...new Set((options.data ?? []).filter((o) => isActive(o)).map(contractSymbol))].sort();
  const optionQuotes = useQuery({
    queryKey: ['option-quotes', contracts],
    queryFn: () => fetchOptionQuotes(contracts),
    enabled: contracts.length > 0,
    placeholderData: keepPreviousData,
    refetchInterval: MINUTE,
    retry: 1,
  });

  const quotesByTicker = useMemo(() => new Map((quotes.data ?? []).map((q) => [q.symbol, q])), [quotes.data]);
  const optionPrices = useMemo(() => new Map((optionQuotes.data ?? []).map((q) => [q.contract, q])), [optionQuotes.data]);
  const summaries = summarizeByTicker(holdings.data ?? [], options.data ?? [], quotesByTicker, optionPrices);

  const pricesLoading = !listReady || (tickers.length > 0 && quotes.isPending);
  const peIncomplete = pe.isError || (!!pe.data && !pe.isPlaceholderData && (tickers.length > MAX_PE_STOCKS || peTickers.some((t) => !(t in pe.data))));
  const problems = [
    holdings.error && (holdings.error as Error).message,
    options.error && !notSetUp && (options.error as Error).message,
    quotes.error && `Stock prices couldn't be loaded: ${(quotes.error as ApiError).message}`,
    optionQuotes.error && `Option prices couldn't be loaded: ${(optionQuotes.error as ApiError).message}`,
  ].filter(Boolean);
  const ownFailed = holdings.isError || (options.isError && !notSetUp);

  const lookUp = async (ticker: string) => {
    setLookUpError(null);
    try {
      const { symbol } = await checkTicker(ticker);
      setLookedUp((prev) => (prev.includes(symbol) ? prev : [...prev, symbol]));
      setOpenChains((prev) => new Set(prev).add(symbol));
    } catch (error) {
      setLookUpError((error as ApiError).message);
    }
  };

  const refreshOptions = () => queryClient.invalidateQueries({ queryKey: ['options', userId] });
  const loading = <p role="status" className="py-8 text-center text-white/75">Loading your options…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[1.9rem] leading-tight">Options</h2>
          <p className="text-white/75 mt-1">Compare option premiums and follow the puts and calls you hold.</p>
        </div>
        {!notSetUp && (
          <button
            onClick={() => setAdding({})}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-onaccent px-4 py-2.5 transition-colors"
          >
            <Plus size={18} />
            Add option
          </button>
        )}
      </div>

      <div className="flex border-b border-white/15">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`flex-1 md:flex-none px-1 md:px-5 py-3 -mb-px border-b-2 ${
              tab === t.id ? 'border-emerald-600 font-semibold' : 'border-transparent text-white/75 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notSetUp && tab !== 'stocks' && (
        <p className="border border-white/15 p-4">Saving your own options isn't available yet. Please check back soon.</p>
      )}
      {problems.map((problem) => (
        <p key={problem as string} role="alert" className="border border-red-500/30 bg-red-500/10 text-red-300 p-4">{problem}</p>
      ))}
      {lookUpError && tab === 'stocks' && <p role="alert" className="text-red-400">{lookUpError}</p>}

      {tab === 'stocks' && (
        <OptionStocks
          tickers={tickers}
          quotes={quotesByTicker}
          priceEarnings={pe.data ?? {}}
          peIncomplete={peIncomplete}
          loading={pricesLoading}
          onLookUp={lookUp}
          onAdd={notSetUp ? undefined : setAdding}
          open={openChains}
          onOpen={setOpenChains}
        />
      )}
      {/* If shares or options failed to load, these would show wrong counts rather than none */}
      {tab === 'yours' && !ownFailed && (pricesLoading ? loading : (
        <OptionHoldings
          summaries={summaries}
          optionPrices={optionPrices}
          canSave={!notSetUp}
          onAdd={() => setAdding({})}
          onChanged={refreshOptions}
        />
      ))}
      {tab === 'exercised' && !ownFailed && (pricesLoading ? loading : <OptionScenario summaries={summaries} />)}

      {adding && (
        <OptionForm
          start={adding}
          onClose={() => setAdding(null)}
          onSaved={() => {
            refreshOptions();
            setTab('yours');
          }}
        />
      )}
    </div>
  );
};

export default Options;
