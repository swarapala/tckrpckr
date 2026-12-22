// Ranking for the ticker suggestions. Kept apart from app.js so it can be tested without API keys.

// Large, widely held stocks and funds go first among equally good matches
const POPULAR = new Set(
  ('AAPL MSFT NVDA AMZN GOOGL GOOG META TSLA BRK.B JPM V MA UNH JNJ WMT PG HD KO PEP COST MCD DIS NFLX XOM CVX ' +
    'ABBV LLY MRK PFE BAC WFC C GS MS T VZ INTC AMD CSCO ORCL IBM CRM ADBE AVGO QCOM TXN BA CAT GE HON F GM NKE ' +
    'SBUX TGT LOW UPS FDX PYPL SPY VOO IVV VTI QQQ DIA IWM VYM SCHD VUG VTV BND AGG GLD VXUS VEA VWO').split(' ')
);

const TICKER_RE = /^[A-Z]{1,5}([.-][A-Z]{1,3})?$/;

/** "brk-b" and "BRK/B" both mean BRK.B, which is how Alpaca writes it. Returns null if it can't be a ticker. */
function normalizeTicker(raw) {
  const ticker = String(raw || '').trim().toUpperCase().replace(/[-/]/, '.');
  return TICKER_RE.test(ticker) ? ticker : null;
}

/** Keep only what suggestions need from Alpaca's asset list. */
function trimAssets(assets) {
  return assets
    .filter((a) => a.status === 'active' && TICKER_RE.test(a.symbol))
    .map((a) => ({
      symbol: a.symbol,
      name: String(a.name || '').replace(/\s+(Common Stock|Common Shares|Ordinary Shares)$/i, ''),
      exchange: a.exchange,
    }));
}

/** So "coca cola" finds Coca-Cola and "mcdonalds" finds McDonald's */
const plainName = (text) =>
  text
    .toUpperCase()
    .replace(/['’.]/g, '')
    .replace(/[^A-Z0-9&]+/g, ' ')
    .trim();

function score(asset, q, symbolQuery) {
  const name = plainName(asset.name);
  let s;
  if (asset.symbol === symbolQuery) return 0;
  if (symbolQuery && asset.symbol.startsWith(symbolQuery)) s = 2;
  else if (name.startsWith(q)) s = 2;
  else if (q.length >= 2 && name.includes(` ${q}`)) s = 4;
  else return null;
  if (POPULAR.has(asset.symbol)) s -= 1;
  if (asset.exchange === 'OTC') s += 4; // over-the-counter shares are rarely what people mean
  return s;
}

/** Best matches for what has been typed so far, by ticker or company name. */
function searchSymbols(assets, query, limit = 6) {
  const typed = String(query || '').trim().toUpperCase().slice(0, 40);
  const q = plainName(typed);
  if (!q) return [];
  const symbolQuery = /^[A-Z./-]+$/.test(typed) ? typed.replace(/[-/]/, '.') : null;
  const hits = [];
  for (const asset of assets) {
    const s = score(asset, q, symbolQuery);
    if (s != null) hits.push([s, asset]);
  }
  hits.sort(
    (a, b) => a[0] - b[0] || a[1].symbol.length - b[1].symbol.length || (a[1].symbol < b[1].symbol ? -1 : 1)
  );
  return hits.slice(0, limit).map((h) => h[1]);
}

module.exports = { normalizeTicker, trimAssets, searchSymbols, TICKER_RE };
