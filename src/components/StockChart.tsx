import React, { useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useResolvedTheme } from '../lib/preferences';

interface ChartDataPoint {
  date: string;
  close: number;
  open: number;
  high: number;
  low: number;
  volume: number;
}

interface StockChartProps {
  data: ChartDataPoint[] | undefined;
  ticker: string;
}

const StockChart: React.FC<StockChartProps> = ({ data, ticker }) => {
  const [showBollinger, setShowBollinger] = useState(false);
  const [showSMA, setShowSMA] = useState(true);
  const theme = useResolvedTheme();
  const colors =
    theme === 'light'
      ? { grid: '#d1d5db', axis: '#4b5563', tooltipBg: '#ffffff', tooltipBorder: '#d1d5db' }
      : { grid: '#334155', axis: '#cbd5e1', tooltipBg: '#1e293b', tooltipBorder: '#334155' };

  // Short ranges (1D, 5D) have several points per day, so label them with times
  const isIntraday =
    !!data && data.length > 1 &&
    new Date(data[data.length - 1].date).getTime() - new Date(data[0].date).getTime() < 7 * 24 * 60 * 60 * 1000;
  const minClose = data && data.length ? Math.min(...data.map((d) => d.close)) : 0;

  const chartData = useMemo(() => {
    if (!data || data.length === 0) return [];

    const calculateSMA = (period: number) => {
      return data.map((point, idx) => {
        if (idx < period - 1) return null;
        const sum = data.slice(idx - period + 1, idx + 1).reduce((acc, p) => acc + p.close, 0);
        return sum / period;
      });
    };

    const calculateBollingerBands = (period = 20, stdDev = 2) => {
      const sma = calculateSMA(period);
      return data.map((point, idx) => {
        if (idx < period - 1) return { upper: null, middle: null, lower: null };
        
        const slice = data.slice(idx - period + 1, idx + 1);
        const mean = sma[idx];
        if (mean === null) return { upper: null, middle: null, lower: null };
        
        const variance = slice.reduce((acc, p) => acc + Math.pow(p.close - mean, 2), 0) / period;
        const std = Math.sqrt(variance);
        
        return {
          upper: mean + stdDev * std,
          middle: mean,
          lower: mean - stdDev * std,
        };
      });
    };

    const sma20 = calculateSMA(20);
    const sma50 = calculateSMA(50);
    const bollinger = calculateBollingerBands(20, 2);

    return data.map((point, idx) => ({
      ...point,
      sma20: sma20[idx],
      sma50: sma50[idx],
      bollingerUpper: bollinger[idx].upper,
      bollingerMiddle: bollinger[idx].middle,
      bollingerLower: bollinger[idx].lower,
      displayDate: isIntraday
        ? new Date(point.date).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
        : new Date(point.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }),
    }));
  }, [data, isIntraday]);

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;

    const data = payload[0].payload;
    return (
      <div className="bg-white/5 border border-white/15 rounded-lg p-4 shadow-xl">
        <p className="text-sm text-white/75 mb-2">{data.displayDate}</p>
        <div className="space-y-1 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-white/75">Close:</span>
            <span className="font-semibold">${data.close.toFixed(2)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/75">High:</span>
            <span className="text-green-400">${data.high.toFixed(2)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/75">Low:</span>
            <span className="text-red-400">${data.low.toFixed(2)}</span>
          </div>
          {showSMA && data.sma20 && (
            <div className="flex justify-between gap-4">
              <span className="text-white/75">SMA20:</span>
              <span className="text-white/80">${data.sma20.toFixed(2)}</span>
            </div>
          )}
          {showSMA && data.sma50 && (
            <div className="flex justify-between gap-4">
              <span className="text-white/75">SMA50:</span>
              <span className="text-purple-400">${data.sma50.toFixed(2)}</span>
            </div>
          )}
          {showBollinger && data.bollingerUpper && (
            <>
              <div className="flex justify-between gap-4">
                <span className="text-white/75">BB Upper:</span>
                <span className="text-orange-400">${data.bollingerUpper.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-white/75">BB Lower:</span>
                <span className="text-cyan-400">${data.bollingerLower.toFixed(2)}</span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  if (!chartData || chartData.length === 0) {
    return (
      <div className="flex items-center justify-center h-96 text-white/75">
        No chart data available
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-4">
        <label className="flex items-center gap-2 text-sm text-white/80 cursor-pointer">
          <input
            type="checkbox"
            checked={showBollinger}
            onChange={(e) => setShowBollinger(e.target.checked)}
            className="w-4 h-4 rounded border-slate-600 bg-white/5"
          />
          Bollinger Bands
        </label>
        <label className="flex items-center gap-2 text-sm text-white/80 cursor-pointer">
          <input
            type="checkbox"
            checked={showSMA}
            onChange={(e) => setShowSMA(e.target.checked)}
            className="w-4 h-4 rounded border-slate-600 bg-white/5"
          />
          Moving Averages
        </label>
      </div>

      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
          <XAxis
            dataKey="displayDate"
            stroke={colors.axis}
            style={{ fontSize: '14px' }}
            tickLine={false}
          />
          <YAxis
            stroke={colors.axis}
            style={{ fontSize: '14px' }}
            tickLine={false}
            domain={['auto', 'auto']}
            tickFormatter={(value) => `$${value.toFixed(minClose < 20 ? 2 : 0)}`}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend />

          {showBollinger && (
            <>
              <Line
                type="monotone"
                dataKey="bollingerUpper"
                stroke="#fb923c"
                strokeWidth={1}
                dot={false}
                name="BB Upper"
                strokeDasharray="5 5"
              />
              <Line
                type="monotone"
                dataKey="bollingerLower"
                stroke="#22d3ee"
                strokeWidth={1}
                dot={false}
                name="BB Lower"
                strokeDasharray="5 5"
              />
            </>
          )}

          {showSMA && (
            <>
              <Line
                type="monotone"
                dataKey="sma20"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={false}
                name="SMA 20"
              />
              <Line
                type="monotone"
                dataKey="sma50"
                stroke="#a855f7"
                strokeWidth={2}
                dot={false}
                name="SMA 50"
              />
            </>
          )}

          <Line
            type="monotone"
            dataKey="close"
            stroke="#10b981"
            strokeWidth={3}
            dot={false}
            name="Close Price"
          />
        </LineChart>
      </ResponsiveContainer>

      <ResponsiveContainer width="100%" height={150}>
        <AreaChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
          <XAxis
            dataKey="displayDate"
            stroke={colors.axis}
            style={{ fontSize: '14px' }}
            tickLine={false}
          />
          <YAxis
            stroke={colors.axis}
            style={{ fontSize: '14px' }}
            tickLine={false}
            tickCount={3}
            allowDecimals={false}
            width={70}
            tickFormatter={(value) =>
              new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: colors.tooltipBg,
              border: `1px solid ${colors.tooltipBorder}`,
              borderRadius: '0.5rem',
            }}
          />
          <Area
            type="monotone"
            dataKey="volume"
            stroke="#6366f1"
            fill="#6366f1"
            fillOpacity={0.6}
            name="Volume"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default StockChart;