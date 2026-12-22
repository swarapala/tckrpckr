// Reading option data from Alpaca. Kept apart from app.js so it can be tested without API keys.

// AAPL260116C00150000: AAPL, Jan 16 2026, call, strike $150.00
const CONTRACT_RE = /^([A-Z]{1,6})(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/;

/** Contract symbols leave out the dot: BRK.B options start with BRKB. */
const optionRoot = (ticker) => ticker.replace('.', '');

/** Splits a contract symbol into its parts, or returns null if it isn't one. */
function parseContract(raw) {
  const contract = String(raw || '').trim().toUpperCase();
  const m = CONTRACT_RE.exec(contract);
  if (!m) return null;
  return {
    contract,
    root: m[1],
    expiry: `20${m[2]}-${m[3]}-${m[4]}`,
    type: m[5] === 'C' ? 'call' : 'put',
    strike: Number(m[6]) / 1000,
  };
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Bid, ask, delta and implied volatility from one Alpaca option snapshot. */
function optionQuote(snap) {
  const bid = snap.LatestQuote?.BidPrice ?? null;
  const ask = snap.LatestQuote?.AskPrice || null; // an ask of 0 means nobody is offering
  return {
    bid: ask == null && !bid ? null : bid,
    ask,
    delta: snap.Greeks?.delta ?? null,
    iv: snap.ImpliedVolatility || null, // fraction: 0.25 means 25%
  };
}

/** One contract's value now: midway between bid and ask, or its last trade if there's no two-sided quote. */
function optionPrice(snap) {
  const { bid, ask } = optionQuote(snap);
  if (bid != null && ask != null) return (bid + ask) / 2;
  return snap.LatestTrade?.Price ?? null;
}

/**
 * The contract's close on the trading day before the latest one, to work out a 1-day change.
 * Many contracts don't trade every day, so an older close is not used: it would show several days' change as one.
 */
function optionPreviousClose(snap, previousDay) {
  if (!previousDay) return null;
  const bar = [snap.dailyBar, snap.prevDailyBar].find((b) => b?.t?.slice(0, 10) === previousDay);
  return bar?.c ?? null;
}

module.exports = { optionRoot, parseContract, isDate, optionQuote, optionPrice, optionPreviousClose };
