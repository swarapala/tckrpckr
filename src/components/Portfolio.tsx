import React, { useState, useEffect } from 'react';
import { Plus, TrendingUp, TrendingDown, Trash2, Edit2, X } from 'lucide-react';
import { fetchStockQuote, fetchQuotes, ApiError } from '../services/api';
import {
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

  // Form state
  const [ticker, setTicker] = useState('');
  const [shares, setShares] = useState('');
  const [avgCost, setAvgCost] = useState('');

  // Load portfolio and positions
  useEffect(() => {
    loadPortfolio();
  }, []);

  const loadPortfolio = async () => {
    setLoading(true);
    const portfolio = await getDefaultPortfolio();
    
    if (portfolio) {
      setPortfolioId(portfolio.id);
      const loadedPositions = await getPositions(portfolio.id);
      setPositions(loadedPositions);
      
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
    }
    
    setLoading(false);
  };

  // Close modal on Esc key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAddModal(false);
        setEditingPosition(null);
      }
    };

    if (showAddModal || editingPosition) {
      window.addEventListener('keydown', handleEsc);
      return () => window.removeEventListener('keydown', handleEsc);
    }
  }, [showAddModal, editingPosition]);

  const handleAddPosition = async () => {
    if (!portfolioId) return;
    
    const newPosition = await addPositionDB(
      portfolioId,
      ticker,
      parseFloat(shares),
      parseFloat(avgCost)
    );

    if (newPosition) {
      // Fetch current price
      try {
        const quote = await fetchStockQuote(ticker);
        newPosition.currentPrice = quote.price ?? undefined;
      } catch (error) {
        // Position is saved; it just shows "—" until a price is available
      }

      setPositions([...positions, newPosition]);
      setShowAddModal(false);
      setTicker('');
      setShares('');
      setAvgCost('');
    }
  };

  const handleEditPosition = async () => {
    if (!editingPosition?.id) return;

    const success = await updatePositionDB(
      editingPosition.id,
      parseFloat(shares),
      parseFloat(avgCost)
    );

    if (success) {
      setPositions(
        positions.map((p) =>
          p.id === editingPosition.id
            ? { ...p, shares: parseFloat(shares), avgCost: parseFloat(avgCost) }
            : p
        )
      );
      setEditingPosition(null);
      setTicker('');
      setShares('');
      setAvgCost('');
    }
  };

  const handleDeletePosition = async (id: string) => {
    const success = await deletePositionDB(id);
    
    if (success) {
      setPositions(positions.filter((p) => p.id !== id));
    }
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
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 mx-auto mb-4"></div>
          <p className="font-mono text-white/80">Loading your portfolio…</p>
        </div>
      </div>
    );
  }

  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Portfolio</h2>
          <p className="text-white/75 mt-1">Your positions, valued at the latest trade price.</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-onaccent px-4 py-2 rounded-lg transition-colors"
        >
          <Plus size={18} />
          Add position
        </button>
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

      {/* Summary */}
      <div className="panel-ticks bg-black rounded-xl border border-white/10 grid grid-cols-1 md:grid-cols-3">
        <div className="px-6 py-5 border-b md:border-b-0 md:border-r border-white/10">
          <div className="section-label mb-1">Total value</div>
          <div className="font-mono text-2xl font-medium tracking-tight">${fmt(totalValue)}</div>
        </div>
        <div className="px-6 py-5 border-b md:border-b-0 md:border-r border-white/10">
          <div className="section-label mb-1">Total cost</div>
          <div className="font-mono text-2xl font-medium tracking-tight">${fmt(totalCost)}</div>
        </div>
        <div className="px-6 py-5">
          <div className="section-label mb-1">Total gain / loss</div>
          <div className={`font-mono text-2xl font-medium tracking-tight ${totalGainLoss >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {totalGainLoss >= 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(totalGainLoss))}
            <span className="text-base ml-2">({totalGainLossPercent >= 0 ? '+' : ''}{totalGainLossPercent.toFixed(2)}%)</span>
          </div>
        </div>
      </div>

      {/* Positions */}
      <div className="bg-black rounded-xl border border-white/10">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h3 className="section-label">Positions</h3>
          <span className="font-mono text-sm text-white/50">{positions.length} held</span>
        </div>
        {positions.length > 0 ? (
          <div className="overflow-x-auto">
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
              <tbody className="font-mono">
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
                      <td className={`px-3 py-3 whitespace-nowrap ${gainLoss == null ? 'text-white/60' : gainLoss >= 0 ? 'text-green-400' : 'text-red-400'}`}>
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
                          <span className="text-white/60">—</span>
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
                            onClick={() => handleDeletePosition(position.id!)}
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
        ) : (
          <div className="px-6 py-12 text-center">
            <h3 className="text-xl font-semibold mb-2">Add your first position</h3>
            <p className="text-white/75 mb-6">Enter a ticker, the number of shares and what you paid, and we'll track its value.</p>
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

      {/* Add/Edit Modal */}
      {(showAddModal || editingPosition) && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="panel-ticks bg-black border border-white/15 rounded-xl p-6 max-w-md w-full">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold">{editingPosition ? `Edit ${ticker}` : 'Add position'}</h3>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setEditingPosition(null);
                  setTicker('');
                  setShares('');
                  setAvgCost('');
                }}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Ticker</label>
                <input
                  type="text"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value.toUpperCase())}
                  disabled={!!editingPosition}
                  className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-emerald-600 disabled:opacity-50 uppercase"
                  placeholder="AAPL"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Shares</label>
                <input
                  type="number"
                  value={shares}
                  onChange={(e) => setShares(e.target.value)}
                  className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-emerald-600"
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
                  className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-emerald-600"
                  placeholder="150.00"
                  step="0.01"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingPosition(null);
                    setTicker('');
                    setShares('');
                    setAvgCost('');
                  }}
                  className="flex-1 border border-white/15 hover:bg-white/5 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={editingPosition ? handleEditPosition : handleAddPosition}
                  disabled={!ticker || !shares || !avgCost}
                  className="flex-1 bg-emerald-700 text-onaccent hover:bg-emerald-800 disabled:bg-white/10 disabled:cursor-not-allowed py-2 rounded-lg transition-colors"
                >
                  {editingPosition ? 'Save changes' : 'Add position'}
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