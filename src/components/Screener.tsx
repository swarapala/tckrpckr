import React, { useState, useMemo, useEffect } from 'react';
import { Search, Download, Eye, RefreshCw } from 'lucide-react';
import { fetchQuotes, ApiError } from '../services/api';

interface Stock {
  ticker: string;
  price: number;
  changePercent?: number;
  volume?: number;
  avgVolume?: number;
  week52Low?: number;
  week52High?: number;
  highLowRatio?: number;
  currentToLow?: number;
  currentToHigh?: number;
}

type ColumnKey = keyof Stock;

const Screener: React.FC = () => {
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [sortColumn, setSortColumn] = useState<ColumnKey>('ticker');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  const [filters, setFilters] = useState({
    minPrice: '',
    maxPrice: '',
  });

  const [visibleColumns, setVisibleColumns] = useState<Set<ColumnKey>>(
    new Set(['ticker', 'price', 'changePercent', 'week52Low', 'week52High', 'currentToHigh'])
  );

  const allColumns: { key: ColumnKey; label: string; category: string }[] = [
    { key: 'ticker', label: 'Ticker', category: 'Basic' },
    { key: 'price', label: 'Price', category: 'Basic' },
    { key: 'changePercent', label: 'Today %', category: 'Basic' },
    { key: 'volume', label: "Today's Volume", category: 'Volume' },
    { key: 'avgVolume', label: 'Avg Volume', category: 'Volume' },
    { key: 'week52Low', label: '52W Low', category: '52-Week Range' },
    { key: 'week52High', label: '52W High', category: '52-Week Range' },
    { key: 'highLowRatio', label: 'High ÷ Low', category: '52-Week Range' },
    { key: 'currentToLow', label: 'Price ÷ 52W Low', category: '52-Week Range' },
    { key: 'currentToHigh', label: 'Price ÷ 52W High', category: '52-Week Range' },
  ];

  // Load stocks on component mount
  useEffect(() => {
    loadStocks();
  }, []);

  const loadStocks = async () => {
    setLoading(true);
    try {
      // For now, use a curated list of major stocks
      // In production, you'd fetch from Alpaca's assets endpoint
      const majorTickers = [
        'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'META', 'TSLA', 'BRK.B', 'UNH', 'JNJ',
        'V', 'WMT', 'JPM', 'PG', 'MA', 'HD', 'CVX', 'MRK', 'ABBV', 'KO',
        'PEP', 'AVGO', 'COST', 'ADBE', 'MCD', 'CSCO', 'ACN', 'TMO', 'NKE', 'DIS',
        'ABT', 'VZ', 'CRM', 'TXN', 'DHR', 'NFLX', 'INTC', 'AMD', 'QCOM', 'CMCSA',
        'PM', 'UNP', 'LIN', 'NEE', 'BMY', 'RTX', 'SPGI', 'HON', 'UPS', 'LOW',
        'T', 'BA', 'AMGN', 'BLK', 'IBM', 'CAT', 'GE', 'DE', 'ELV', 'SBUX',
        'GS', 'ISRG', 'AXP', 'MDLZ', 'ADI', 'TJX', 'GILD', 'MMC', 'CI', 'LMT',
        'SYK', 'BKNG', 'MO', 'ZTS', 'PLD', 'CB', 'DUK', 'SO', 'VRTX', 'ADP',
        'REGN', 'SCHW', 'NOW', 'PGR', 'CVS', 'ETN', 'MMM', 'CL', 'NOC', 'SHW',
        'PYPL', 'FISV', 'ICE', 'USB', 'MCO', 'BSX', 'EOG', 'WM', 'ITW', 'APD'
      ];

      const quotes = await fetchQuotes(majorTickers);
      const validStocks: Stock[] = quotes
        .filter((q) => q.price != null)
        .map((q) => {
          const price = q.price as number;
          const low = q.fiftyTwoWeekLow ?? undefined;
          const high = q.fiftyTwoWeekHigh ?? undefined;
          return {
            ticker: q.symbol,
            price,
            changePercent: q.changePercent != null ? q.changePercent * 100 : undefined,
            volume: q.volume ?? undefined,
            avgVolume: q.avgVolume ?? undefined,
            week52Low: low,
            week52High: high,
            highLowRatio: high && low ? high / low : undefined,
            currentToLow: low ? price / low : undefined,
            currentToHigh: high ? price / high : undefined,
          };
        });
      setStocks(validStocks);
      setLoadError(null);
    } catch (error) {
      setLoadError((error as ApiError).message);
    } finally {
      setLoading(false);
    }
  };

  const toggleColumn = (column: ColumnKey) => {
    const newVisible = new Set(visibleColumns);
    if (newVisible.has(column)) {
      newVisible.delete(column);
    } else {
      newVisible.add(column);
    }
    setVisibleColumns(newVisible);
  };

  const handleSort = (column: ColumnKey) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const filteredAndSortedStocks = useMemo(() => {
    let result = stocks.filter(stock => {
      if (searchTerm && !stock.ticker.toLowerCase().includes(searchTerm.toLowerCase())) {
        return false;
      }

      if (filters.minPrice && stock.price < parseFloat(filters.minPrice)) return false;
      if (filters.maxPrice && stock.price > parseFloat(filters.maxPrice)) return false;

      return true;
    });

    result.sort((a, b) => {
      const aVal = a[sortColumn];
      const bVal = b[sortColumn];
      
      if (aVal === undefined || bVal === undefined) return 0;
      
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDirection === 'asc' 
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      }
      
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }
      
      return 0;
    });

    return result;
  }, [stocks, searchTerm, filters, sortColumn, sortDirection]);

  const formatValue = (key: ColumnKey, value: any) => {
    if (value === undefined || value === null) return 'N/A';

    switch (key) {
      case 'price':
      case 'week52Low':
      case 'week52High':
        return value.toFixed(2);
      case 'changePercent':
        return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
      case 'volume':
      case 'avgVolume':
        return (value / 1e6).toFixed(2) + 'M';
      case 'highLowRatio':
      case 'currentToLow':
      case 'currentToHigh':
        return value.toFixed(2);
      default:
        return value;
    }
  };

  const exportToCSV = () => {
    const headers = Array.from(visibleColumns).join(',');
    const rows = filteredAndSortedStocks.map(stock => 
      Array.from(visibleColumns).map(col => stock[col]).join(',')
    );
    const csv = [headers, ...rows].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'screener-results.csv';
    a.click();
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 mx-auto mb-4"></div>
          <p className="text-white/80">Loading stocks…</p>
          <p className="text-white/75 mt-2">Fetching data for 100 large US companies</p>
        </div>
      </div>
    );
  }
  // Error state - if no stocks loaded
if (!loading && stocks.length === 0) {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="bg-black border border-white/10 rounded-xl p-8 max-w-md text-center">
        <h2 className="text-[1.9rem] leading-tight mb-2">Stocks couldn't be loaded</h2>
        <p className="text-white/75 mb-6">
          {loadError || "We couldn't load stock data. Please try again."}
        </p>
        <button
          onClick={loadStocks}
          className="bg-emerald-700 hover:bg-emerald-800 text-onaccent px-6 py-3 rounded-lg transition-colors"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[1.9rem] leading-tight">Screener</h2>
          <p className="text-white/75 mt-1">
            <span className="text-white">{filteredAndSortedStocks.length}</span> large US companies<span className="hidden md:inline"> · select a column heading to sort</span>
          </p>
        </div>
        <div className="grid grid-cols-3 md:flex gap-2 w-full md:w-auto">
          <button
            onClick={loadStocks}
            className="flex items-center justify-center gap-2 whitespace-nowrap border border-white/15 hover:bg-white/5 px-2 md:px-4 py-2.5 md:py-2 rounded-lg transition-colors"
          >
            <RefreshCw size={16} className="shrink-0 max-[359px]:hidden" />
            Refresh
          </button>
          <button
            onClick={() => setShowColumnPicker(!showColumnPicker)}
            aria-pressed={showColumnPicker}
            className={`flex items-center justify-center gap-2 whitespace-nowrap border px-2 md:px-4 py-2.5 md:py-2 rounded-lg transition-colors ${showColumnPicker ? 'border-emerald-600 bg-white/5' : 'border-white/15 hover:bg-white/5'}`}
          >
            <Eye size={16} className="shrink-0 max-[359px]:hidden" />
            Columns
          </button>
          <button
            onClick={exportToCSV}
            className="flex items-center justify-center gap-2 whitespace-nowrap bg-emerald-700 text-onaccent hover:bg-emerald-800 px-2 md:px-4 py-2.5 md:py-2 rounded-lg transition-colors"
          >
            <Download size={16} className="shrink-0 max-[359px]:hidden" />
            <span>Export<span className="hidden md:inline"> CSV</span></span>
          </button>
        </div>
      </div>

      {/* Column Picker */}
      {showColumnPicker && (
        <div className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
          <h3 className="section-label mb-4">Columns</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(
              allColumns.reduce((acc, col) => {
                if (!acc[col.category]) acc[col.category] = [];
                acc[col.category].push(col);
                return acc;
              }, {} as Record<string, typeof allColumns>)
            ).map(([category, cols]) => (
              <div key={category}>
                <div className="text-sm font-medium text-white/70 mb-2">{category}</div>
                <div className="space-y-2">
                  {cols.map(col => (
                    <label key={col.key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visibleColumns.has(col.key)}
                        onChange={() => toggleColumn(col.key)}
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <span className="text-sm">{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
        <h3 className="section-label mb-4">Filters</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <div className="col-span-2 md:col-span-1">
            <label className="block text-sm text-white/75 mb-2">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/75 pointer-events-none" size={16} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
                placeholder="AAPL"
                autoComplete="off"
                className="w-full bg-white/5 border border-white/15 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm text-white/75 mb-2">Minimum price ($)</label>
            <input
              type="number"
              value={filters.minPrice}
              onChange={(e) => setFilters({...filters, minPrice: e.target.value})}
              placeholder="0"
              className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-sm text-white/75 mb-2">Maximum price ($)</label>
            <input
              type="number"
              value={filters.maxPrice}
              onChange={(e) => setFilters({...filters, maxPrice: e.target.value})}
              placeholder="1000"
              className="w-full bg-white/5 border border-white/15 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* Results */}
      {/* Phones: a list with a sort menu, since the table is wider than the screen */}
      <div className="md:hidden">
        <div className="flex items-center gap-2 mb-3">
          <label htmlFor="screener-sort" className="text-sm text-white/75 shrink-0">Sort by</label>
          <select
            id="screener-sort"
            value={sortColumn}
            onChange={(e) => {
              setSortColumn(e.target.value as ColumnKey);
              setSortDirection('asc');
            }}
            className="flex-1 min-w-0 border rounded-lg px-3 py-2.5"
          >
            {allColumns.map((col) => (
              <option key={col.key} value={col.key}>{col.label}</option>
            ))}
          </select>
          <button
            onClick={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
            className="shrink-0 border border-white/30 rounded-lg px-3 py-2.5"
          >
            {sortColumn === 'ticker'
              ? sortDirection === 'asc' ? 'A to Z' : 'Z to A'
              : sortDirection === 'asc' ? 'Low first' : 'High first'}
          </button>
        </div>
        <ul className="bg-black border border-white/10 divide-y divide-white/10">
          {filteredAndSortedStocks.map((stock) => {
            const extra = allColumns.filter(
              (col) => visibleColumns.has(col.key) && !['ticker', 'price', 'changePercent'].includes(col.key)
            );
            return (
              <li key={stock.ticker} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{stock.ticker}</span>
                  <span>
                    {stock.price.toFixed(2)}
                    {stock.changePercent != null && (
                      <span className={`inline-block min-w-[4.5rem] text-right text-sm ${stock.changePercent >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {formatValue('changePercent', stock.changePercent)}
                      </span>
                    )}
                  </span>
                </div>
                {extra.length > 0 && (
                  <dl className="mt-1 text-sm">
                    {extra.map((col) => (
                      <div key={col.key} className="flex justify-between gap-2">
                        <dt className="text-white/70">{col.label}</dt>
                        <dd>{formatValue(col.key, stock[col.key])}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
        {filteredAndSortedStocks.length === 0 && <p className="py-6 text-center text-white/75">No stocks match these filters.</p>}
      </div>

      <div className="hidden md:block bg-black rounded-xl border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-white/10">
              <tr>
                {Array.from(visibleColumns).map(column => {
                  const colDef = allColumns.find(c => c.key === column);
                  return (
                    <th
                      key={column}
                      onClick={() => handleSort(column)}
                      aria-sort={sortColumn === column ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                      className={`section-label px-4 py-3 cursor-pointer hover:bg-white/5 transition-colors whitespace-nowrap ${column === 'ticker' ? 'text-left' : 'text-right'} ${sortColumn === column ? '!text-emerald-400' : ''}`}
                    >
                      {colDef?.label}
                      {sortColumn === column && <span className="ml-1 text-xs">{sortDirection === 'asc' ? '▲' : '▼'}</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filteredAndSortedStocks.map((stock, idx) => (
                <tr
                  key={stock.ticker}
                  className={`border-b border-white/5 hover:bg-white/5 transition-colors ${idx % 2 === 1 ? 'bg-white/[0.02]' : ''}`}
                >
                  {Array.from(visibleColumns).map(column => (
                    <td key={column} className={`px-4 py-2.5 text-sm ${column === 'ticker' ? 'text-left' : 'text-right'}`}>
                      {column === 'ticker' ? (
                        <span className="font-medium text-white">{stock[column]}</span>
                      ) : (
                        <span className={
                          column === 'currentToHigh' && stock[column]! < 0.7 ? 'text-red-400 font-medium' :
                          column === 'currentToHigh' && stock[column]! < 0.85 ? 'text-yellow-400' :
                          column === 'currentToHigh' && stock[column]! > 0.95 ? 'text-green-400 font-medium' :
                          column === 'currentToLow' && stock[column]! > 2.0 ? 'text-green-400 font-medium' :
                          column === 'currentToLow' && stock[column]! > 1.5 ? 'text-green-300' :
                          column === 'currentToLow' && stock[column]! < 1.2 ? 'text-red-400 font-medium' :
                          column === 'highLowRatio' && stock[column]! > 2.5 ? 'text-yellow-400' :
                          column === 'changePercent' ? (stock[column]! >= 0 ? 'text-green-400' : 'text-red-400') :
                          ''
                        }>
                          {formatValue(column, stock[column])}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Screener;