import React, { useEffect, useMemo, useState } from 'react';
import type { PricePoint } from '../services/api';
import {
  ComposedChart,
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

export interface ChartLines {
  bollinger: boolean;
  averages: boolean;
}

interface StockChartProps {
  data: PricePoint[] | undefined;
  ticker: string;
  /** Which lines are drawn. Kept by the page, so they stay as chosen when the chart reloads. */
  lines: ChartLines;
  onLinesChange: (lines: ChartLines) => void;
}

const StockChart: React.FC<StockChartProps> = ({ data, ticker, lines, onLinesChange }) => {
  const { bollinger: showBollinger, averages: showSMA } = lines;
  const isPhone = useIsPhone();
  // Color tokens from App.css, so the chart follows the theme
  const token = (name: string, alpha = 1) => `rgb(var(--c-${name}) / ${alpha})`;
  const colors = {
    grid: token('fg', 0.12), axis: token('fg', 0.65), tooltipBg: token('surface'), tooltipBorder: token('fg', 0.2),
    gain: token('gain'), loss: token('loss'), sma20: token('warn'), sma50: token('line'), band: token('band'), volume: token('fg', 0.4),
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

    return data.map((point) => ({
      ...point,
      band: point.bandLower != null && point.bandUpper != null ? [point.bandLower, point.bandUpper] : null,
      displayDate: isIntraday
        ? new Date(point.date).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
        : new Date(point.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }),
    }));
  }, [data, isIntraday]);

  // The lines start at the left edge unless the stock is too new to have enough earlier prices
  const first = data?.[0];
  const linesCutShort =
    !!first && ((showBollinger && first.bandUpper == null) || (showSMA && (first.sma20 == null || first.sma50 == null)));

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
          {showBollinger && data.band && (
            <>
              <div className="flex justify-between gap-4">
                <span className="text-white/75">Upper band:</span>
                <span style={{ color: colors.band }}>${data.bandUpper.toFixed(2)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-white/75">Lower band:</span>
                <span style={{ color: colors.band }}>${data.bandLower.toFixed(2)}</span>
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
            onChange={(e) => onLinesChange({ ...lines, bollinger: e.target.checked })}
            className="w-4 h-4 accent-emerald-700"
          />
          Bollinger bands
        </label>
        <label className="flex items-center gap-2 text-sm text-white/80 cursor-pointer">
          <input
            type="checkbox"
            checked={showSMA}
            onChange={(e) => onLinesChange({ ...lines, averages: e.target.checked })}
            className="w-4 h-4 accent-emerald-700"
          />
          Moving averages (20 and 50)
        </label>
      </div>

      <ResponsiveContainer width="100%" height={isPhone ? 280 : 400}>
        <ComposedChart data={chartData} margin={{ top: 5, right: isPhone ? 0 : 10, left: 0, bottom: 5 }}>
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
            <Area
              type="monotone"
              dataKey="band"
              stroke={colors.band}
              strokeWidth={1.5}
              fill={colors.band}
              fillOpacity={0.12}
              activeDot={false}
              name="Bollinger bands"
            />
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
                strokeDasharray="7 3"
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
        </ComposedChart>
      </ResponsiveContainer>

      {linesCutShort && (
        <p className="text-sm text-white/70">
          There aren't enough earlier prices for {ticker} to draw every line across the whole chart.
        </p>
      )}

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