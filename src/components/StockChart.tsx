import React, { useEffect, useMemo, useState } from 'react';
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

/** True on phone-width screens, following rotation and resizing. */
function useIsPhone() {
  const [query] = useState(() => window.matchMedia('(max-width: 767px)'));
  const [isPhone, setIsPhone] = useState(query.matches);
  useEffect(() => {
    const update = () => setIsPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [query]);
  return isPhone;
}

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
  const isPhone = useIsPhone();
  // Color tokens from App.css, so the chart follows the theme
  const token = (name: string, alpha = 1) => `rgb(var(--c-${name}) / ${alpha})`;
  const colors = {
    grid: token('fg', 0.12), axis: token('fg', 0.65), tooltipBg: token('surface'), tooltipBorder: token('fg', 0.2),
    gain: token('gain'), loss: token('loss'), sma20: token('warn'), sma50: token('line'), band: token('fg', 0.5), volume: token('fg', 0.4),
  };
  const axisStyle = { fontSize: '13px', fontFamily: 'var(--font-text)' };
  const axisWidth = isPhone ? 58 : 70; // same for both charts, so they line up
  const up = !!data && data.length > 1 && data[data.length - 1].close >= data[0].close;

  // Short ranges (1D, 5D) have several points per day, so label them with times
  const isIntraday =
    !!data && data.length > 1 &&
    new Date(data[data.length - 1].date).getTime() - new Date(data[0].date).getTime() < 7 * 24 * 60 * 60 * 1000;
  const closes = data && data.length ? data.map((d) => d.close) : [0];
  // Show cents when prices are small or the range is narrow, so axis labels never repeat
  const showCents = Math.min(...closes) < 20 || Math.max(...closes) - Math.min(...closes) < 8;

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
      <div className="bg-black border border-white/15 rounded-lg px-4 py-3">
        <p className="text-sm text-white/70 mb-2">{data.displayDate}</p>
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
              <span style={{ color: colors.sma20 }}>${data.sma20.toFixed(2)}</span>
            </div>
          )}
          {showSMA && data.sma50 && (
            <div className="flex justify-between gap-4">
              <span className="text-white/75">SMA50:</span>
              <span style={{ color: colors.sma50 }}>${data.sma50.toFixed(2)}</span>
            </div>
          )}
          {showBollinger && data.bollingerUpper && (
            <>
              <div className="flex justify-between gap-4">
                <span className="text-white/75">BB Upper:</span>
                <span className="text-white/80">${data.bollingerUpper.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-white/75">BB Lower:</span>
                <span className="text-white/80">${data.bollingerLower.toFixed(2)}</span>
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
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <label className="flex items-center gap-2 text-sm text-white/80 cursor-pointer">
          <input
            type="checkbox"
            checked={showBollinger}
            onChange={(e) => setShowBollinger(e.target.checked)}
            className="w-4 h-4 accent-emerald-700"
          />
          Bollinger bands
        </label>
        <label className="flex items-center gap-2 text-sm text-white/80 cursor-pointer">
          <input
            type="checkbox"
            checked={showSMA}
            onChange={(e) => setShowSMA(e.target.checked)}
            className="w-4 h-4 accent-emerald-700"
          />
          Moving averages (20 and 50)
        </label>
      </div>

      <ResponsiveContainer width="100%" height={isPhone ? 280 : 400}>
        <LineChart data={chartData} margin={{ top: 5, right: isPhone ? 0 : 10, left: 0, bottom: 5 }}>
          <CartesianGrid stroke={colors.grid} vertical={false} />
          <XAxis
            dataKey="displayDate"
            minTickGap={isPhone ? 40 : 20}
            stroke={colors.axis}
            style={axisStyle}
            tickLine={false}
          />
          <YAxis
            stroke={colors.axis}
            style={axisStyle}
            tickLine={false}
            domain={['auto', 'auto']}
            width={axisWidth}
            tickCount={isPhone ? 4 : 5}
            tickFormatter={(value) => `$${value.toFixed(showCents ? 2 : 0)}`}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: colors.axis, strokeDasharray: '3 3' }} />
          <Legend wrapperStyle={axisStyle} iconType="plainline" />

          {showBollinger && (
            <>
              <Line
                type="monotone"
                dataKey="bollingerUpper"
                stroke={colors.band}
                strokeWidth={1}
                dot={false}
                name="BB Upper"
                strokeDasharray="5 5"
              />
              <Line
                type="monotone"
                dataKey="bollingerLower"
                stroke={colors.band}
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
                stroke={colors.sma20}
                strokeWidth={1.5}
                dot={false}
                name="SMA 20"
              />
              <Line
                type="monotone"
                dataKey="sma50"
                stroke={colors.sma50}
                strokeWidth={1.5}
                dot={false}
                name="SMA 50"
              />
            </>
          )}

          <Line
            type="monotone"
            dataKey="close"
            stroke={up ? colors.gain : colors.loss}
            strokeWidth={2}
            dot={false}
            name="Close"
          />
        </LineChart>
      </ResponsiveContainer>

      <ResponsiveContainer width="100%" height={isPhone ? 110 : 150}>
        <AreaChart data={chartData} margin={{ top: 5, right: isPhone ? 0 : 10, left: 0, bottom: 5 }}>
          <CartesianGrid stroke={colors.grid} vertical={false} />
          <XAxis
            dataKey="displayDate"
            minTickGap={isPhone ? 40 : 20}
            stroke={colors.axis}
            style={axisStyle}
            tickLine={false}
          />
          <YAxis
            stroke={colors.axis}
            style={axisStyle}
            tickLine={false}
            tickCount={3}
            allowDecimals={false}
            width={axisWidth}
            tickFormatter={(value) =>
              new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: colors.tooltipBg,
              border: `1px solid ${colors.tooltipBorder}`,
              borderRadius: '2px',
              fontFamily: axisStyle.fontFamily,
            }}
          />
          <Area
            type="monotone"
            dataKey="volume"
            stroke={colors.volume}
            fill={colors.volume}
            fillOpacity={0.5}
            name="Volume"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default StockChart;