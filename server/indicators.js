// Lines drawn over the price chart: 20 and 50-point averages, and Bollinger bands
// (the 20-point average plus and minus two standard deviations).

const SHORT = 20;
const LONG = 50;
const BAND_WIDTH = 2;

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Adds the lines to each bar, oldest first. A line is null until enough bars came before it. */
function withIndicators(bars) {
  const closes = bars.map((b) => b.close);
  const lastFew = (i, count) => (i + 1 >= count ? closes.slice(i + 1 - count, i + 1) : null);

  return bars.map((bar, i) => {
    const short = lastFew(i, SHORT);
    const long = lastFew(i, LONG);
    const middle = short && mean(short);
    const spread = short && BAND_WIDTH * Math.sqrt(mean(short.map((c) => (c - middle) ** 2)));
    return {
      ...bar,
      sma20: middle,
      sma50: long && mean(long),
      bandUpper: short && middle + spread,
      bandLower: short && middle - spread,
    };
  });
}

module.exports = { withIndicators };
