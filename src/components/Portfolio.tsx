import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, X } from 'lucide-react';
import ImportPositions from './ImportPositions';
import PortfolioCheckup from './PortfolioCheckup';
import ConfirmDialog from './ConfirmDialog';
import LoadFailed from './LoadFailed';
import TickerInput, { keepFocusOnButtons } from './TickerInput';
import { fetchQuotes, checkTicker, ApiError } from '../services/api';
import {
  combineLots,
  mergePositions,
  getDefaultPortfolio,
  getPositions,
  addPosition as addPositionDB,
  updatePosition as updatePositionDB,
  deletePosition as deletePositionDB,
  Position,
} from '../services/portfolio.ts';

const Portfolio: React.FC = () => {
  const [positions, setPositions] = useState<Position[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPosition, setEditingPosition] = useState<Position | null>(null);
  const [loading, setLoading] = useState(true);
  const [portfolioId, setPortfolioId] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form state
  const [ticker, setTicker] = useState('');
  const [shares, setShares] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [tickerError, setTickerError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<Position | null>(null);
  const [combineError, setCombineError] = useState<string | null>(null);

  // Load portfolio and positions
  useEffect(() => {
    loadPortfolio();
  }, []);

  const loadPortfolio = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const portfolio = await getDefaultPortfolio();
      const loadedPositions = await getPositions(portfolio.id);
      setLoadError(null);
      setPortfolioId(portfolio.id);
      // Keep the prices already on screen until new ones arrive
      setPositions((prev) =>
        loadedPositions.map((p) => ({ ...p, currentPrice: prev.find((old) => old.ticker === p.ticker)?.currentPrice }))
      );

      // Fetch current prices in one request
      if (loadedPositions.length > 0) {
        try {
          const quotes = await fetchQuotes(loadedPositions.map((p) => p.ticker));
          setPriceError(null);
          setPositions(prev =>
            prev.map(p => {
              const quote = quotes.find((q) => q.symbol === p.ticker.toUpperCase());
              return quote?.price != null ? { ...p, currentPrice: quote.price } : p;
            })
          );
        } catch (error) {
          setPriceError((error as ApiError).message);
        }
      }
    } catch (error) {
      setLoadError((error as Error).message);
    }
    setLoading(false);
  };

  const closeModal = () => {
    setShowAddModal(false);
    setEditingPosition(null);
    setTicker('');
    setShares('');
    setAvgCost('');
    setTickerError(null);
    setSaveError(null);
  };

  // Close modal on Esc key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
      }
    };

    if (showAddModal || editingPosition) {
      window.addEventListener('keydown', handleEsc);
      return () => window.removeEventListener('keydown', handleEsc);
    }
  }, [showAddModal, editingPosition]);

  // Shares can't be zero or negative; cost can be zero (gifted or spun-off shares)
  const amountsValid = parseFloat(shares) > 0 && parseFloat(avgCost) >= 0;
  const saveFailed = "Your position couldn't be saved. Please try again.";

  // BRK-B and BRK/B are other ways to write BRK.B
  const sameTicker = (saved: string, typed: string) =>
    saved.toUpperCase() === typed.trim().toUpperCase().replace(/[-/]/, '.');

  // Positions that the one in the dialog will be combined with when it's saved.
  // Editing only the amounts of a position leaves other lines of the same stock alone.
  const tickerChanged = !editingPosition || !sameTicker(editingPosition.ticker, ticker);
  const mergeWith = tickerChanged
    ? positions.filter((p) => p.id !== editingPosition?.id && sameTicker(p.ticker, ticker))
    : [];
  const combined = combineLots([{ shares: parseFloat(shares), avgCost: parseFloat(avgCost) }, ...mergeWith]);

  const handleSave = async () => {
    if (saving || !ticker.trim() || !amountsValid) return;
    setTickerError(null);
    setSaveError(null);
    if (!portfolioId) {
      setSaveError(saveFailed);
      return;
    }

    setSaving(true);
    try {
      // Only real tickers are saved
      let symbol = editingPosition?.ticker ?? '';
      if (tickerChanged) {
        try {
          symbol = (await checkTicker(ticker)).symbol;
        } catch (error) {
          setTickerError((error as ApiError).message);
          return;
        }
      }

      let ok: boolean;
      if (mergeWith.length > 0) {
        const [keep, ...merged] = editingPosition ? [editingPosition, ...mergeWith] : mergeWith;
        ok = await mergePositions(keep, { ticker: symbol, ...combined }, merged);
      } else if (editingPosition) {
        ok = await updatePositionDB(editingPosition.id!, parseFloat(shares), parseFloat(avgCost), symbol);
      } else {
        ok = !!(await addPositionDB(portfolioId, symbol, parseFloat(shares), parseFloat(avgCost)));
      }

      if (!ok) {
        setSaveError(saveFailed);
        return;
      }
      await loadPortfolio(false);
      closeModal();
    } finally {
      setSaving(false);
    }
  };

  // Tickers listed more than once, from before positions were combined on saving
  const duplicates = [...new Set(positions.map((p) => p.ticker))]
    .map((symbol) => ({ symbol, lots: positions.filter((p) => p.ticker === symbol) }))
    .filter((d) => d.lots.length > 1);

  const handleCombine = async (symbol: string, lots: Position[]) => {
    if (saving) return;
    setSaving(true);
    setCombineError(null);
    const [keep, ...merged] = lots;
    if (await mergePositions(keep, { ticker: symbol, ...combineLots(lots) }, merged)) {
      await loadPortfolio(false);
    } else {
      setCombineError(`Your ${symbol} positions couldn't be combined. Please try again.`);
    }
    setSaving(false);
  };

  const handleDeletePosition = async (position: Position) => {
    if (!(await deletePositionDB(position.id!))) {
      return `${position.ticker} couldn't be removed. Please try again.`;
    }
    setPositions((prev) => prev.filter((p) => p.id !== position.id));
    return null;
  };

  const openEditModal = (position: Position) => {
    setEditingPosition(position);
    setTicker(position.ticker);
    setShares(position.shares.toString());
    setAvgCost(position.avgCost.toString());
  };

  // Totals only include positions with a current price, so missing prices never look like $0 gain
  const pricedPositions = positions.filter((p) => p.currentPrice != null);
  const unpricedCount = positions.length - pricedPositions.length;
  const totalValue = pricedPositions.reduce((sum, p) => sum + p.currentPrice! * p.shares, 0);
  const totalCost = pricedPositions.reduce((sum, p) => sum + p.avgCost * p.shares, 0);
  const totalGainLoss = totalValue - totalCost;
  const totalGainLossPercent = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 mx-auto mb-4"></div>
          <p className="text-white/80">Loading your portfolio…</p>
        </div>
      </div>
    );
  }

  // Shown instead of the page, so missing positions aren't taken for an empty portfolio
  if (loadError) return <LoadFailed title="Portfolio" message={loadError} onRetry={() => loadPortfolio()} />;

  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[1.9rem] leading-tight">Portfolio</h2>
          <p className="text-white/75 mt-1">Your positions, valued at the latest trade price.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setImporting(true)}
            disabled={!portfolioId}
            className="border border-white/15 hover:bg-white/5 px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
          >
            Import file
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-onaccent px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={18} />
            Add position
          </button>
        </div>
      </div>

      {priceError && (
        <div className="border border-red-500/30 bg-red-500/10 text-red-300 rounded-lg p-4">
          Current prices couldn't be loaded: {priceError}
        </div>
      )}
      {!priceError && unpricedCount > 0 && (
        <p className="text-white/75">
          {unpricedCount} position{unpricedCount > 1 ? 's have' : ' has'} no current price and {unpricedCount > 1 ? 'are' : 'is'} left out of the totals.
        </p>
      )}

      {duplicates.map(({ symbol, lots }) => {
        const total = combineLots(lots);
        return (
          <div key={symbol} className="border border-white/15 p-4 flex items-center justify-between gap-4">
            <div>
              <p>
                <span className="font-semibold">{symbol}</span> is listed {lots.length} times
              </p>
              <p className="text-sm text-white/75">
                Together: {total.shares} shares, average cost ${fmt(total.avgCost)}
              </p>
            </div>
            <button
              onClick={() => handleCombine(symbol, lots)}
              disabled={saving}
              aria-label={`Combine ${symbol} positions`}
              className="shrink-0 border border-white/30 hover:bg-white/5 px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
            >
              Combine
            </button>
          </div>
        );
      })}
      {combineError && <p role="alert" className="text-red-400">{combineError}</p>}

      {/* Summary */}
      <div className="bg-black rounded-xl border border-white/10 grid grid-cols-1 md:grid-cols-3">
        <div className="px-4 py-3 flex items-baseline justify-between md:block md:px-6 md:py-5 border-b md:border-b-0 md:border-r border-white/10">
          <div className="section-label md:mb-1">Total value</div>
          <div className="figure text-xl md:text-2xl text-right md:text-left">${fmt(totalValue)}</div>
        </div>
        <div className="px-4 py-3 flex items-baseline justify-between md:block md:px-6 md:py-5 border-b md:border-b-0 md:border-r border-white/10">
          <div className="section-label md:mb-1">Total cost</div>
          <div className="figure text-xl md:text-2xl text-right md:text-left">${fmt(totalCost)}</div>
        </div>
        <div className="px-4 py-3 flex flex-wrap items-baseline justify-between gap-x-3 md:block md:px-6 md:py-5">
          <div className="section-label whitespace-nowrap md:mb-1">Total gain / loss</div>
          <div className={`figure text-xl md:text-2xl ml-auto text-right md:text-left ${totalGainLoss >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalGainLoss >= 0 ? '+' : '−'}${fmt(Math.abs(totalGainLoss))}
            <span className="block xl:inline text-base xl:ml-2 whitespace-nowrap">({totalGainLossPercent >= 0 ? '+' : ''}{totalGainLossPercent.toFixed(2)}%)</span>
          </div>
        </div>
      </div>

      {/* Positions */}
      <div className="bg-black rounded-xl border border-white/10">
        <div className="px-4 md:px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h3 className="section-label">Positions</h3>
          <span className="text-sm text-white/70">{positions.length} held</span>
        </div>
        {positions.length > 0 ? (
          <>
          {/* Phones and tablets: one block per position, since the table needs a wide screen */}
          <ul className="xl:hidden divide-y divide-white/10">
            {positions.map((position) => {
              const price = position.currentPrice;
              const value = price != null ? price * position.shares : null;
              const cost = position.avgCost * position.shares;
              const gain = value != null ? value - cost : null;
              const gainPercent = gain != null && cost > 0 ? (gain / cost) * 100 : 0;
              return (
                <li key={position.id} className="p-4 md:px-6">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-lg font-semibold">{position.ticker}</span>
                    <span className="figure text-xl">{value != null ? `$${fmt(value)}` : 'No price'}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 mt-0.5">
                    <span className="text-sm text-white/70">{position.shares} shares</span>
                    {gain != null && (
                      <span className={`text-sm text-right ${gain >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {gain >= 0 ? '+' : '−'}${fmt(Math.abs(gain))} ({gain >= 0 ? '+' : '−'}
                        {Math.abs(gainPercent).toFixed(2)}%)
                      </span>
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-3 mt-2">
                    <div className="text-sm text-white/70">
                      <div>Price {price != null ? price.toFixed(2) : '—'}</div>
                      <div>
                        Avg cost {position.avgCost.toFixed(2)}
                        {value != null && totalValue > 0 && `, ${((value / totalValue) * 100).toFixed(1)}% of total`}
                      </div>
                    </div>
                    <div className="flex -mr-3 -mb-3">
                      <button
                        onClick={() => openEditModal(position)}
                        aria-label={`Edit ${position.ticker}`}
                        className="w-11 h-11 flex items-center justify-center"
                      >
                        <Edit2 size={17} className="text-white/70" />
                      </button>
                      <button
                        onClick={() => setRemoving(position)}
                        aria-label={`Delete ${position.ticker}`}
                        className="w-11 h-11 flex items-center justify-center"
                      >
                        <Trash2 size={17} className="text-red-400" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden xl:block relative overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="section-label text-right border-b border-white/10">
                  <th className="px-6 py-3 text-left font-medium">Ticker</th>
                  <th className="px-3 py-3 font-medium">Shares</th>
                  <th className="px-3 py-3 font-medium">Avg cost</th>
                  <th className="px-3 py-3 font-medium">Price</th>
                  <th className="px-3 py-3 font-medium">Value</th>
                  <th className="px-3 py-3 font-medium">Gain / loss</th>
                  <th className="px-3 py-3 text-left font-medium">Weight</th>
                  <th className="px-6 py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {positions.map((position) => {
                  const currentPrice = position.currentPrice;
                  const value = currentPrice != null ? currentPrice * position.shares : null;
                  const cost = position.avgCost * position.shares;
                  const gainLoss = value != null ? value - cost : null;
                  const gainLossPercent = gainLoss != null && cost > 0 ? (gainLoss / cost) * 100 : 0;
                  const weight = value != null && totalValue > 0 ? (value / totalValue) * 100 : null;

                  return (
                    <tr key={position.id} className="border-b border-white/5 last:border-b-0 hover:bg-white/5 transition-colors text-right">
                      <td className="px-6 py-3 text-left font-medium">{position.ticker}</td>
                      <td className="px-3 py-3">{position.shares}</td>
                      <td className="px-3 py-3">{position.avgCost.toFixed(2)}</td>
                      <td className="px-3 py-3">{currentPrice != null ? currentPrice.toFixed(2) : '—'}</td>
                      <td className="px-3 py-3">{value != null ? fmt(value) : '—'}</td>
                      <td className={`px-3 py-3 whitespace-nowrap ${gainLoss == null ? 'text-white/70' : gainLoss >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {gainLoss != null
                          ? `${gainLoss >= 0 ? '+' : '−'}${fmt(Math.abs(gainLoss))} (${gainLossPercent >= 0 ? '+' : ''}${gainLossPercent.toFixed(2)}%)`
                          : '—'}
                      </td>
                      <td className="px-3 py-3 text-left">
                        {weight != null ? (
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-1.5 bg-white/10">
                              <div className="h-full bg-emerald-600" style={{ width: `${weight}%` }} />
                            </div>
                            <span className="text-sm text-white/70">{weight.toFixed(1)}%</span>
                          </div>
                        ) : (
                          <span className="text-white/70">—</span>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex gap-1 justify-end font-sans">
                          <button
                            onClick={() => openEditModal(position)}
                            aria-label={`Edit ${position.ticker}`}
                            title="Edit"
                            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                          >
                            <Edit2 size={16} className="text-white/70" />
                          </button>
                          <button
                            onClick={() => setRemoving(position)}
                            aria-label={`Delete ${position.ticker}`}
                            title="Delete"
                            className="p-2 hover:bg-red-500/20 rounded-lg transition-colors"
                          >
                            <Trash2 size={16} className="text-red-400" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <div className="px-6 py-12 text-center">
            <h3 className="text-xl font-semibold mb-2">Add your first position</h3>
            <p className="text-white/75 mb-6">Enter a ticker, the number of shares and what you paid, and we'll track its value. You can also import a file from your broker.</p>
            <button
              onClick={() => setShowAddModal(true)}
              className="bg-emerald-700 hover:bg-emerald-800 text-onaccent px-5 py-2.5 rounded-lg transition-colors inline-flex items-center gap-2"
            >
              <Plus size={18} />
              Add position
            </button>
          </div>
        )}
      </div>

      <PortfolioCheckup positions={positions} />

      {importing && portfolioId && (
        <ImportPositions
          portfolioId={portfolioId}
          positions={positions}
          onClose={() => setImporting(false)}
          onSaved={() => loadPortfolio(false)}
        />
      )}

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.ticker}?`}
          confirmLabel="Remove"
          busyLabel="Removing…"
          onConfirm={() => handleDeletePosition(removing)}
          onClose={() => setRemoving(null)}
        >
          <p>
            {removing.shares} shares at an average cost of ${fmt(removing.avgCost)} will be taken off your portfolio
            here. This can't be undone, but you can add them again.
          </p>
        </ConfirmDialog>
      )}

      {/* Add/Edit Modal */}
      {(showAddModal || editingPosition) && (
        <div onMouseDown={keepFocusOnButtons} className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-4">
          <div className="bg-black border border-white/15 rounded-xl p-6 max-w-md w-full max-h-full overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl">{editingPosition ? `Edit ${editingPosition.ticker}` : 'Add position'}</h3>
              <button
                onClick={closeModal}
                aria-label="Close"
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <TickerInput
                value={ticker}
                onChange={(value) => {
                  setTicker(value);
                  setTickerError(null);
                }}
                error={tickerError}
                onEnter={handleSave}
                autoFocus={!editingPosition}
              />

              <div>
                <label className="block text-sm font-medium mb-2">Shares</label>
                <input
                  type="number"
                  value={shares}
                  onChange={(e) => setShares(e.target.value)}
                  className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-600"
                  placeholder="100"
                  step="0.0001"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Average cost per share ($)</label>
                <input
                  type="number"
                  value={avgCost}
                  onChange={(e) => setAvgCost(e.target.value)}
                  className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 focus:outline-none focus:border-emerald-600"
                  placeholder="150.00"
                  step="0.01"
                />
              </div>

              {mergeWith.length > 0 && (
                <p className="text-sm border border-white/15 p-3" aria-live="polite">
                  You already hold {combineLots(mergeWith).shares} shares of {mergeWith[0].ticker}.
                  {amountsValid
                    ? ` Saving makes it one position: ${combined.shares} shares, average cost $${fmt(combined.avgCost)}.`
                    : ' These will be added to that position.'}
                </p>
              )}

              {saveError && <p role="alert" className="text-sm text-red-400">{saveError}</p>}

              <div className="flex gap-3 pt-4">
                <button
                  onClick={closeModal}
                  className="flex-1 border border-white/15 hover:bg-white/5 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || !ticker.trim() || !amountsValid}
                  className="flex-1 bg-emerald-700 text-onaccent hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed py-2 rounded-lg transition-colors"
                >
                  {saving ? 'Saving…' : editingPosition ? 'Save changes' : 'Add position'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Portfolio;