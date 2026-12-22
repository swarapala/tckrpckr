import React, { useState, useEffect } from 'react';
import { Plus, X, RefreshCw } from 'lucide-react';
import { useQueries } from '@tanstack/react-query';
import Sparkline from './Sparkline';
import QuoteRow from './QuoteRow';
import {
  getDefaultWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  Watchlist as WatchlistType,
} from '../services/watchlist';
import ConfirmDialog from './ConfirmDialog';
import LoadFailed from './LoadFailed';
import TickerInput, { keepFocusOnButtons } from './TickerInput';
import { fetchQuotes, fetchStockData, checkTicker, Quote, ApiError } from '../services/api';

interface StockData {
  ticker: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
}

const Watchlist: React.FC = () => {
  const [watchlist, setWatchlist] = useState<WatchlistType | null>(null);
  const [stockData, setStockData] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTicker, setNewTicker] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    loadWatchlist();
  }, []);

  // Latest session's prices for each stock, drawn as a sparkline on its card
  const intraday = useQueries({
    queries: stockData.map((stock) => ({
      queryKey: ['historical', stock.ticker, '1D'],
      queryFn: () => fetchStockData(stock.ticker, '1D'),
      refetchInterval: 5 * 60000,
    })),
  });

  const loadWatchlist = async () => {
    setLoading(true);
    try {
      const data = await getDefaultWatchlist();
      setLoadError(null);
      setWatchlist(data);
      if (data.tickers?.length > 0) await loadStockPrices(data.tickers);
    } catch (error) {
      setLoadError((error as Error).message);
    }
    setLoading(false);
  };

  const loadStockPrices = async (tickers: string[]) => {
    let quotes: Quote[] = [];
    try {
      quotes = await fetchQuotes(tickers);
      setPriceError(null);
    } catch (error) {
      setPriceError((error as ApiError).message);
    }

    setStockData(
      tickers.map((ticker) => {
        const quote = quotes.find((q) => q.symbol === ticker.toUpperCase());
        return {
          ticker,
          price: quote?.price ?? null,
          change: quote?.change ?? null,
          changePercent: quote?.changePercent != null ? quote.changePercent * 100 : null,
        };
      })
    );
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setNewTicker('');
    setAddError(null);
  };

  const handleAddTicker = async () => {
    if (adding || !newTicker.trim()) return;
    const saveFailed = "The stock couldn't be added. Please try again.";
    setAddError(null);
    if (!watchlist) {
      setAddError(saveFailed);
      return;
    }

    setAdding(true);
    try {
      // Only real tickers are saved
      const { symbol } = await checkTicker(newTicker);
      if (await addToWatchlist(watchlist.id, symbol)) {
        closeAddModal();
        await loadWatchlist();
      } else {
        setAddError(saveFailed);
      }
    } catch (error) {
      setAddError((error as ApiError).message);
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveTicker = async (ticker: string) => {
    if (!watchlist || !(await removeFromWatchlist(watchlist.id, ticker))) {
      return `${ticker} couldn't be removed. Please try again.`;
    }
    setWatchlist({ ...watchlist, tickers: watchlist.tickers.filter((t) => t !== ticker) });
    setStockData((prev) => prev.filter((s) => s.ticker !== ticker));
    return null;
  };

  const handleRefresh = async () => {
    if (!watchlist) return;
    
    setRefreshing(true);
    await loadStockPrices(watchlist.tickers);
    setRefreshing(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 mx-auto mb-4"></div>
          <p className="text-white/80">Loading watchlist…</p>
        </div>
      </div>
    );
  }

  if (loadError) return <LoadFailed title="Watchlist" message={loadError} onRetry={loadWatchlist} />;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[1.9rem] leading-tight">Watchlist</h2>
          <p className="text-white/75 mt-1">Stocks you're keeping an eye on. Prices refresh every minute.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 border border-white/15 hover:bg-white/5 px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-onaccent px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={18} />
            Add stock
          </button>
        </div>
      </div>

      {priceError && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-lg p-4">
          Prices couldn't be loaded: {priceError}
        </div>
      )}
      {watchlist && watchlist.tickers.length > 0 ? (
        <>
        <div className="md:hidden bg-black border border-white/10">
          {stockData.map((stock, i) => (
            <QuoteRow
              key={stock.ticker}
              title={stock.ticker}
              price={stock.price}
              change={stock.change}
              changePercent={stock.changePercent}
              values={(intraday[i]?.data || []).map((p) => p.close)}
              action={
                <button
                  onClick={() => setRemoving(stock.ticker)}
                  aria-label={`Remove ${stock.ticker} from watchlist`}
                  className="shrink-0 -mr-3 w-11 h-11 flex items-center justify-center text-white/70"
                >
                  <X size={18} />
                </button>
              }
            />
          ))}
        </div>
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {stockData.map((stock, i) => {
            const up = (stock.change ?? 0) >= 0;
            return (
              <div
                key={stock.ticker}
                className="bg-black rounded-xl border border-white/10 overflow-hidden"
              >
                <div className="px-5 pt-4">
                  <div className="flex items-start justify-between">
                    <h3 className="text-lg font-medium">{stock.ticker}</h3>
                    <button
                      onClick={() => setRemoving(stock.ticker)}
                      aria-label={`Remove ${stock.ticker} from watchlist`}
                      title="Remove from watchlist"
                      className="-mr-2 -mt-1 p-1.5 text-white/70 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="figure text-3xl mt-1">
                    {stock.price != null ? stock.price.toFixed(2) : <span className="text-white/70 text-base">Price unavailable</span>}
                  </div>
                  {stock.change != null && stock.changePercent != null && (
                    <div className={`text-sm mt-1 ${up ? 'text-green-400' : 'text-red-400'}`}>
                      {up ? '+' : ''}
                      {stock.change.toFixed(2)} ({up ? '+' : ''}
                      {stock.changePercent.toFixed(2)}%) <span className="text-white/70">today</span>
                    </div>
                  )}
                </div>
                <div className="mt-3 px-5 pb-4">
                  <Sparkline values={(intraday[i]?.data || []).map((p) => p.close)} up={up} height={44} />
                </div>
              </div>
            );
          })}
        </div>
        </>
      ) : (
        <div className="bg-black rounded-xl px-6 py-12 border border-white/10 text-center">
          <h3 className="text-xl font-semibold mb-2">Start your watchlist</h3>
          <p className="text-white/75 mb-6">Add a ticker to follow its price here.</p>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-emerald-700 hover:bg-emerald-800 text-onaccent px-5 py-2.5 rounded-lg transition-colors inline-flex items-center gap-2"
          >
            <Plus size={18} />
            Add stock
          </button>
        </div>
      )}

      {/* Add Stock Modal */}
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing}?`}
          confirmLabel="Remove"
          busyLabel="Removing…"
          onConfirm={() => handleRemoveTicker(removing)}
          onClose={() => setRemoving(null)}
        >
          <p>It will be taken off your watchlist. You can add it again at any time.</p>
        </ConfirmDialog>
      )}

      {showAddModal && (
        <div onMouseDown={keepFocusOnButtons} className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-4">
          <div className="bg-black border border-white/15 rounded-xl p-6 max-w-md w-full max-h-full overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl">Add to watchlist</h3>
              <button
                onClick={closeAddModal}
                aria-label="Close"
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <TickerInput
                value={newTicker}
                onChange={(value) => {
                  setNewTicker(value);
                  setAddError(null);
                }}
                error={addError}
                onEnter={handleAddTicker}
                autoFocus
              />

              <div className="flex gap-3 pt-4">
                <button
                  onClick={closeAddModal}
                  className="flex-1 border border-white/15 hover:bg-white/5 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddTicker}
                  disabled={adding || !newTicker.trim()}
                  className="flex-1 bg-emerald-700 text-onaccent hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed py-2 rounded-lg transition-colors"
                >
                  {adding ? 'Adding…' : 'Add stock'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Watchlist;