const express = require('express');
const cors = require('cors');

const Anthropic = require('@anthropic-ai/sdk');
const Alpaca = require('@alpacahq/alpaca-trade-api');
const { cached, cachedEach, findSaved, isFresh, forget } = require('./cache');
const { optionRoot, parseContract, isDate, optionQuote, optionPrice, optionPreviousClose } = require('./options');
const { addDays } = require('./digest');
const digestRoutes = require('./digestRoutes');
const { withIndicators } = require('./indicators');
const { normalizeTicker, trimAssets, searchSymbols } = require('./symbols');
const { pickMetrics, shapeCompany, readFigures, SUMMARY_SYSTEM, summaryRequest, readSummary, answerText, citedSources } = require('./company');

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const alpaca = new Alpaca({
  keyId: process.env.ALPACA_API_KEY,
  secretKey: process.env.ALPACA_SECRET_KEY,
  paper: true, // Paper account; we only read market data
});

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

const app = express();

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// ALLOWED_ORIGINS: comma-separated list (e.g. "https://strikewiz.com,http://localhost:5173").
// Unset = allow any origin (every /api route still requires a logged-in user).
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// Same-origin requests (the app itself, including Vercel preview URLs) are always allowed.
app.use(
  cors((req, cb) => {
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    let sameOrigin = !origin;
    try {
      sameOrigin = sameOrigin || (!!host && new URL(origin).host === host);
    } catch {
      // Malformed Origin header: treat as cross-origin
    }
    if (!allowedOrigins.length || sameOrigin || allowedOrigins.includes(origin)) {
      return cb(null, { origin: true });
    }
    cb(new Error('Origin not allowed'));
  })
);
app.use(express.json({ limit: '500kb' }));

// ---------------------------------------------------------------------------
// Auth: every /api route requires a valid Supabase session token
// ---------------------------------------------------------------------------

async function requireUser(req, res, next) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.error('SUPABASE_URL / SUPABASE_ANON_KEY not configured');
    return res.status(500).json({ error: 'Server auth is not configured' });
  }

  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Please sign in' });
  }

  try {
    // Cache verified tokens briefly so we don't call Supabase on every request
    const user = await cached(`auth:${token}`, 60 * 1000, async () => {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return null;
      return response.json();
    });

    if (!user || !user.id) {
      forget(`auth:${token}`);
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }

    req.user = { id: user.id, email: user.email, token };
    next();
  } catch (error) {
    console.error('Auth check failed:', error);
    res.status(503).json({ error: 'Could not verify your session. Please try again.' });
  }
}

// ---------------------------------------------------------------------------
// Per-user rate limiting (fixed window, in memory)
// ---------------------------------------------------------------------------

const rateBuckets = new Map();

function rateLimit({ name, limit, windowMs, message }) {
  return (req, res, next) => {
    const key = `${name}:${req.user.id}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      res.set('Retry-After', Math.ceil((bucket.resetAt - now) / 1000));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(key);
  }
}, 10 * 60 * 1000).unref();

const CHAT_LIMIT_PER_HOUR = Number(process.env.CHAT_LIMIT_PER_HOUR || 20);
const chatRateLimit = rateLimit({
  name: 'chat',
  limit: CHAT_LIMIT_PER_HOUR,
  windowMs: 60 * 60 * 1000,
  message: "You've reached the number of AI questions you can ask in an hour. Please try again later.",
});

// Health check (no sign-in needed)
app.get(['/health', '/api/health'], (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// The weekly email has its own sign-in checks, because the schedule and the unsubscribe link have no user
app.use(
  '/api/weekly-email',
  digestRoutes({
    supabaseUrl: SUPABASE_URL,
    supabaseKey: SUPABASE_ANON_KEY,
    requireUser,
    rateLimit,
    parseTicker: normalizeTicker,
    data: {
      marketDate: () => marketDate(),
      getAssetInfo: (symbol) => getAssetInfo(symbol),
      getWeekBars: (symbols, week) => getWeekBars(symbols, week),
      getWeekNews: (symbol, week) => getWeekNews(symbol, week),
    },
  })
);

app.use(
  '/api',
  requireUser,
  rateLimit({
    name: 'api',
    limit: 300,
    windowMs: 60 * 1000,
    message: 'Too many requests. Please wait a minute and try again.',
  })
);

// ---------------------------------------------------------------------------
// Market data helpers (Alpaca)
// ---------------------------------------------------------------------------

const parseTicker = normalizeTicker;

// Alpaca's free plan cannot query the most recent 15 minutes of consolidated data
const recentCutoff = () => new Date(Date.now() - 16 * 60 * 1000);

function dataOptions(extra) {
  const opts = { ...extra };
  if (process.env.ALPACA_FEED) opts.feed = process.env.ALPACA_FEED;
  return opts;
}

// If Alpaca can't answer, prices up to this much older are shown instead of none
const PRICE_STALE = 10 * 60 * 1000;

async function getAssetInfo(ticker) {
  return cached(`asset:${ticker}`, 24 * 60 * 60 * 1000, async () => {
    try {
      return await alpaca.getAsset(ticker);
    } catch (error) {
      if (error?.response?.status === 404 || error?.statusCode === 404) return null;
      throw error;
    }
  });
}

// Every active US stock and fund, for suggestions. Requests that arrive while it loads share one download.
let assetListPromise = null;
let assetListExpires = 0;

function getAssetList() {
  if (!assetListPromise || assetListExpires <= Date.now()) {
    assetListExpires = Date.now() + 24 * 60 * 60 * 1000;
    assetListPromise = alpaca.getAssets({ status: 'active', asset_class: 'us_equity' }).then(trimAssets);
    assetListPromise.catch(() => {
      assetListPromise = null; // try again on the next request
    });
  }
  return assetListPromise;
}

const getSnapshots = (symbols) =>
  cachedEach(
    'snap',
    symbols,
    30 * 1000,
    async (missing) => {
      const result = new Map();
      // Alpaca accepts many symbols per call; chunk to keep URLs reasonable
      for (let i = 0; i < missing.length; i += 100) {
        const snaps = await alpaca.getSnapshots(missing.slice(i, i + 100));
        for (const snap of snaps) result.set(snap.symbol, snap);
      }
      return result;
    },
    { staleMs: PRICE_STALE }
  );

// One year of daily bars per symbol, used for 52-week figures and average volume.
// Adjusted for splits, so a 10-for-1 split doesn't look like a 90% fall.
const getYearStats = (symbols) =>
  cachedEach('year', symbols, 60 * 60 * 1000, fetchYearStats, { staleMs: 24 * 60 * 60 * 1000 });

async function fetchYearStats(symbols) {
  const bars = await alpaca.getMultiBarsV2(
    symbols,
    dataOptions({
      start: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString(),
      end: recentCutoff().toISOString(),
      timeframe: '1Day',
      adjustment: 'split',
    })
  );
  const stats = new Map();
  for (const [symbol, list] of bars) {
    if (!list.length) continue;
    // Stocks listed less than a year ago have no price from 52 weeks back
    const daysCovered = (Date.now() - Date.parse(list[0].Timestamp)) / (24 * 60 * 60 * 1000);
    stats.set(symbol, {
      yearAgoClose: daysCovered >= 355 ? list[0].ClosePrice : null,
      fiftyTwoWeekHigh: Math.max(...list.map((b) => b.HighPrice)),
      fiftyTwoWeekLow: Math.min(...list.map((b) => b.LowPrice)),
      avgVolume: list.reduce((sum, b) => sum + b.Volume, 0) / list.length,
    });
  }
  return stats;
}

/** Daily bars for a trading week and the one before it, for the weekly email. Adjusted for splits. */
async function getWeekBars(symbols, { monday, friday }) {
  const fetchBars = (some) =>
    alpaca.getMultiBarsV2(
      some,
      dataOptions({
        start: addDays(monday, -7),
        end: `${addDays(friday, 1)}T00:00:00Z`, // Friday evening in New York
        timeframe: '1Day',
        adjustment: 'split',
      })
    );
  const result = new Map();
  const add = (bars) => bars.forEach((list, symbol) => result.set(symbol, list));
  for (let i = 0; i < symbols.length; i += 100) {
    const some = symbols.slice(i, i + 100);
    try {
      add(await fetchBars(some));
    } catch (error) {
      // One ticker that Alpaca doesn't know fails the whole request, so ask for each on its own
      console.error('Weekly prices, trying one at a time:', error?.message || error);
      for (let j = 0; j < some.length; j += 10) {
        const settled = await Promise.allSettled(some.slice(j, j + 10).map((symbol) => fetchBars([symbol])));
        settled.forEach((outcome) => outcome.status === 'fulfilled' && add(outcome.value));
      }
    }
  }
  return result;
}

function quoteFromSnapshot(symbol, snap, stats) {
  const price = snap?.LatestTrade?.Price ?? snap?.DailyBar?.ClosePrice ?? null;
  const prevClose = snap?.PrevDailyBar?.ClosePrice ?? null;
  const change = price != null && prevClose ? price - prevClose : null;
  return {
    symbol,
    price,
    previousClose: prevClose,
    change,
    changePercent: change != null ? change / prevClose : null, // fraction, e.g. 0.012 = 1.2%
    volume: snap?.DailyBar?.Volume ?? null,
    fiftyTwoWeekHigh: stats?.fiftyTwoWeekHigh ?? null,
    fiftyTwoWeekLow: stats?.fiftyTwoWeekLow ?? null,
    avgVolume: stats?.avgVolume ?? null,
    // Fraction, price change only (dividends not included)
    fiftyTwoWeekReturn: price != null && stats?.yearAgoClose ? price / stats.yearAgoClose - 1 : null,
    asOf: snap?.LatestTrade?.Timestamp ?? null,
  };
}

function providerError(res, label, error) {
  console.error(`${label}:`, error?.message || error);
  res.status(502).json({ error: 'Market data is temporarily unavailable. Please try again shortly.' });
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// Suggestions while typing a ticker or company name: /api/symbols?q=app
app.get('/api/symbols', async (req, res) => {
  try {
    res.json(searchSymbols(await getAssetList(), req.query.q));
  } catch (error) {
    providerError(res, 'Symbol search', error);
  }
});

// Does this ticker exist? Checked before saving it to a portfolio or watchlist.
// Which of up to 500 tickers are real, for importing a file. Answers with our spelling of each one.
app.post('/api/symbols/check', async (req, res) => {
  const symbols = Array.isArray(req.body?.symbols) ? req.body.symbols.slice(0, 500).map(parseTicker).filter(Boolean) : [];
  try {
    const real = new Set((await getAssetList()).map((a) => a.symbol));
    const known = {};
    for (const symbol of symbols) {
      const dotted = `${symbol.slice(0, -1)}.${symbol.slice(-1)}`; // some brokers write BRK.B as BRKB
      if (real.has(symbol)) known[symbol] = symbol;
      else if (/^[A-Z]+[AB]$/.test(symbol) && real.has(dotted)) known[symbol] = dotted;
    }
    res.json({ known });
  } catch (error) {
    console.error('Ticker list:', error?.message || error);
    res.status(502).json({ error: "We couldn't check the tickers just now, so nothing was imported. Please try again." });
  }
});

app.get('/api/symbols/:ticker', async (req, res) => {
  const ticker = parseTicker(req.params.ticker);
  const typed = String(req.params.ticker).trim().toUpperCase().slice(0, 20);
  const notFound = () =>
    res.status(404).json({ error: `There is no US stock or fund with the ticker ${typed}. Check the spelling, or pick one from the suggestions.` });
  if (!ticker) return notFound();

  try {
    const asset = await getAssetInfo(ticker);
    if (!asset || asset.status !== 'active') return notFound();
    res.json({ symbol: asset.symbol, name: asset.name, exchange: asset.exchange });
  } catch (error) {
    console.error(`Ticker check ${ticker}:`, error?.message || error);
    res.status(502).json({ error: "We couldn't check that ticker just now, so nothing was saved. Please try again." });
  }
});

// Single stock quote
app.get('/api/quote/:ticker', async (req, res) => {
  const ticker = parseTicker(req.params.ticker);
  if (!ticker) return res.status(400).json({ error: 'That does not look like a ticker symbol.' });

  try {
    const asset = await getAssetInfo(ticker);
    if (!asset) return res.status(404).json({ error: `No stock found for ${ticker}.` });

    const [snaps, stats] = await Promise.all([getSnapshots([ticker]), getYearStats([ticker])]);
    const snap = snaps.get(ticker);
    if (!snap) return res.status(404).json({ error: `No recent trading data for ${ticker}.` });

    res.json({
      ...quoteFromSnapshot(ticker, snap, stats.get(ticker)),
      name: asset.name,
      exchange: asset.exchange,
    });
  } catch (error) {
    providerError(res, `Quote ${ticker}`, error);
  }
});

// Several quotes at once: /api/quotes?symbols=AAPL,MSFT
app.get('/api/quotes', async (req, res) => {
  const symbols = [
    ...new Set(
      String(req.query.symbols || '')
        .split(',')
        .map(parseTicker)
        .filter(Boolean)
    ),
  ];
  if (!symbols.length) return res.status(400).json({ error: 'No valid symbols given.' });
  if (symbols.length > 150) return res.status(400).json({ error: 'At most 150 symbols per request.' });

  try {
    const [snaps, stats] = await Promise.all([getSnapshots(symbols), getYearStats(symbols)]);
    const quotes = symbols
      .filter((s) => snaps.has(s))
      .map((s) => quoteFromSnapshot(s, snaps.get(s), stats.get(s)));
    res.json(quotes);
  } catch (error) {
    providerError(res, 'Batch quotes', error);
  }
});

// Price history for charts. `warmUpDays` is how much further back to look, so that the averages and
// Bollinger bands have the earlier prices they need to start at the left edge of the chart.
const RANGES = {
  '1D': { days: 4, warmUpDays: 5, timeframe: '5Min', keepSessions: 1 },
  '5D': { days: 9, warmUpDays: 8, timeframe: '30Min', keepSessions: 5 },
  '1M': { days: 31, warmUpDays: 80, timeframe: '1Day' },
  '3M': { days: 92, warmUpDays: 80, timeframe: '1Day' },
  '6M': { days: 183, warmUpDays: 80, timeframe: '1Day' },
  YTD: { ytd: true, warmUpDays: 80, timeframe: '1Day' },
  '1Y': { days: 365, warmUpDays: 80, timeframe: '1Day' },
  '5Y': { days: 5 * 365, warmUpDays: 360, timeframe: '1Week' },
};

const newYorkDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });
/** The trading day a bar belongs to. Evening trades fall on the next day in UTC, so go by New York time. */
const sessionOf = (bar) => newYorkDay.format(new Date(bar.date));

app.get('/api/historical/:ticker', async (req, res) => {
  const ticker = parseTicker(req.params.ticker);
  if (!ticker) return res.status(400).json({ error: 'That does not look like a ticker symbol.' });

  const rangeKey = RANGES[req.query.range] ? req.query.range : '1M';
  const range = RANGES[rangeKey];
  const start = range.ytd
    ? new Date(new Date().getFullYear(), 0, 1)
    : new Date(Date.now() - range.days * 24 * 60 * 60 * 1000);
  const warmUpStart = new Date(start.getTime() - range.warmUpDays * 24 * 60 * 60 * 1000);

  try {
    const data = await cached(`hist:${ticker}:${rangeKey}`, 5 * 60 * 1000, async () => {
      const loaded = [];
      for await (const bar of alpaca.getBarsV2(
        ticker,
        dataOptions({
          start: warmUpStart.toISOString(),
          end: recentCutoff().toISOString(),
          timeframe: range.timeframe,
          adjustment: 'split', // or a split would look like a crash and throw the lines off
        })
      )) {
        loaded.push({
          date: bar.Timestamp,
          open: bar.OpenPrice,
          high: bar.HighPrice,
          low: bar.LowPrice,
          close: bar.ClosePrice,
          volume: bar.Volume,
        });
      }

      const all = withIndicators(loaded);

      // Intraday ranges: keep only the most recent N trading sessions
      if (range.keepSessions) {
        const sessions = new Set([...new Set(all.map(sessionOf))].slice(-range.keepSessions));
        return all.filter((b) => sessions.has(sessionOf(b)));
      }

      const bars = all.filter((b) => Date.parse(b.date) >= start.getTime());
      return bars;
    }, { staleMs: 60 * 60 * 1000 });

    res.json(data);
  } catch (error) {
    providerError(res, `Historical ${ticker}`, error);
  }
});

// Biggest gainers and losers today. Penny stocks and warrants swing wildly on a few trades, so they're left out.
const MIN_MOVER_PRICE = 5;
const WARRANT_RE = /^[A-Z]{4}[WRU]$|\.(WS|W|U|R|RT)$/; // How Nasdaq and the NYSE mark warrants, rights and units

app.get('/api/market/movers', async (req, res) => {
  try {
    const data = await cached('movers', 5 * 60 * 1000, async () => {
      const response = await fetch('https://data.alpaca.markets/v1beta1/screener/stocks/movers?top=50', {
        headers: {
          'APCA-API-KEY-ID': process.env.ALPACA_API_KEY,
          'APCA-API-SECRET-KEY': process.env.ALPACA_SECRET_KEY,
        },
      });
      if (!response.ok) throw new Error(`Alpaca movers error: ${response.status}`);
      const body = await response.json();
      const pick = (list) =>
        (list || [])
          .filter((m) => m.price >= MIN_MOVER_PRICE && parseTicker(m.symbol) && !WARRANT_RE.test(m.symbol))
          .slice(0, 10)
          .map((m) => ({
            symbol: m.symbol,
            price: m.price,
            change: m.change,
            changePercent: m.percent_change, // already a percentage, e.g. 5.4
          }));
      return {
        gainers: pick(body.gainers),
        losers: pick(body.losers),
        lastUpdated: body.last_updated || null,
      };
    }, { shared: true, staleMs: 60 * 60 * 1000 });
    res.json(data);
  } catch (error) {
    providerError(res, 'Movers', error);
  }
});

// Sector performance, measured with the SPDR sector ETFs
const SECTOR_ETFS = [
  { symbol: 'XLK', name: 'Technology' },
  { symbol: 'XLV', name: 'Health Care' },
  { symbol: 'XLF', name: 'Financials' },
  { symbol: 'XLY', name: 'Consumer Discretionary' },
  { symbol: 'XLP', name: 'Consumer Staples' },
  { symbol: 'XLE', name: 'Energy' },
  { symbol: 'XLI', name: 'Industrials' },
  { symbol: 'XLU', name: 'Utilities' },
  { symbol: 'XLB', name: 'Materials' },
  { symbol: 'XLRE', name: 'Real Estate' },
  { symbol: 'XLC', name: 'Communication Services' },
];

app.get('/api/market/sectors', async (req, res) => {
  try {
    const snaps = await getSnapshots(SECTOR_ETFS.map((s) => s.symbol));
    const sectors = SECTOR_ETFS.filter((s) => snaps.has(s.symbol))
      .map((s) => {
        const q = quoteFromSnapshot(s.symbol, snaps.get(s.symbol));
        return { ...s, changePercent: q.changePercent != null ? q.changePercent * 100 : null };
      })
      .filter((s) => s.changePercent != null)
      .sort((a, b) => b.changePercent - a.changePercent);
    res.json(sectors);
  } catch (error) {
    providerError(res, 'Sectors', error);
  }
});

// Whether US markets are open right now (Alpaca's clock accounts for holidays and early closes)
app.get('/api/market/clock', async (req, res) => {
  try {
    const clock = await cached('clock', 30 * 1000, () => alpaca.getClock());
    res.json({
      isOpen: !!clock.is_open,
      nextOpen: clock.next_open,
      nextClose: clock.next_close,
      timestamp: clock.timestamp,
    });
  } catch (error) {
    providerError(res, 'Market clock', error);
  }
});

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const newYorkDate = (date = new Date()) => date.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/** Strikes further than this from the stock price are left out of the chain (0.5 = 50%) */
const STRIKE_RANGE = 0.5;
const MAX_CHAIN_CONTRACTS = 4000;
const MAX_OPTION_QUOTES = 300;

const tickerParam = (req, res) => {
  const ticker = parseTicker(req.params.ticker);
  if (!ticker) res.status(400).json({ error: 'That does not look like a ticker symbol.' });
  return ticker;
};

async function latestPrice(ticker) {
  const snap = (await getSnapshots([ticker])).get(ticker);
  return quoteFromSnapshot(ticker, snap).price;
}

/** Runs a lookup by stock ticker. For tickers with a dot it also tries BRKB if BRK.B finds nothing. */
async function byUnderlying(ticker, lookUp) {
  if (!ticker.includes('.')) return lookUp(ticker);
  const found = await lookUp(ticker).catch(() => []);
  return found.length ? found : lookUp(optionRoot(ticker));
}

// Dates on which a stock's options expire, soonest first. Empty if it has no options.
app.get('/api/options/expirations/:ticker', async (req, res) => {
  const ticker = tickerParam(req, res);
  if (!ticker) return;

  try {
    const dates = await cached(`expirations:${ticker}`, 60 * 60 * 1000, async () => {
      const price = await latestPrice(ticker);
      const contracts = await byUnderlying(ticker, async (symbol) => {
        const found = [];
        let pageToken;
        do {
          const page = await alpaca.sendRequest('/options/contracts', {
            underlying_symbols: symbol,
            type: 'call', // puts expire on the same dates
            expiration_date_gte: newYorkDate(),
            expiration_date_lte: newYorkDate(new Date(Date.now() + 4 * 365 * 24 * 60 * 60 * 1000)),
            ...(price != null && {
              strike_price_gte: (price * (1 - STRIKE_RANGE)).toFixed(2),
              strike_price_lte: (price * (1 + STRIKE_RANGE)).toFixed(2),
            }),
            limit: 10000,
            ...(pageToken && { page_token: pageToken }),
          });
          found.push(...(page.option_contracts || []));
          pageToken = page.next_page_token;
        } while (pageToken);
        return found;
      });
      const root = optionRoot(ticker);
      return [...new Set(contracts.filter((c) => c.root_symbol === root).map((c) => c.expiration_date))].sort();
    }, { shared: true, staleMs: 24 * 60 * 60 * 1000 });
    res.json(dates);
  } catch (error) {
    providerError(res, `Option dates ${ticker}`, error);
  }
});

// Puts or calls on a stock: /api/options/chain/AAPL?type=put&from=2026-01-16&to=2026-01-16
app.get('/api/options/chain/:ticker', async (req, res) => {
  const ticker = tickerParam(req, res);
  if (!ticker) return;
  const type = req.query.type === 'call' ? 'call' : 'put';
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to) || from > to) {
    return res.status(400).json({ error: 'Choose a start date and a later end date.' });
  }

  try {
    const chain = await cached(`chain:${ticker}:${type}:${from}:${to}`, 60 * 1000, async () => {
      const underlyingPrice = await latestPrice(ticker);
      if (underlyingPrice == null) return { underlyingPrice, contracts: [], truncated: false };

      const snaps = await byUnderlying(ticker, (symbol) =>
        alpaca.getOptionChain(symbol, {
          type,
          expiration_date_gte: from,
          expiration_date_lte: to,
          strike_price_gte: (underlyingPrice * (1 - STRIKE_RANGE)).toFixed(2),
          strike_price_lte: (underlyingPrice * (1 + STRIKE_RANGE)).toFixed(2),
          totalLimit: MAX_CHAIN_CONTRACTS,
        })
      );
      const root = optionRoot(ticker);
      const contracts = [];
      for (const snap of snaps) {
        const parts = parseContract(snap.Symbol);
        // Contracts changed by a merger or split have another root (like AAPL1) and may not cover 100 shares
        if (!parts || parts.root !== root) continue;
        contracts.push({
          contract: parts.contract,
          expiry: parts.expiry,
          strike: parts.strike,
          ...optionQuote(snap),
        });
      }
      contracts.sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : a.strike - b.strike));
      return { underlyingPrice, contracts, truncated: snaps.length >= MAX_CHAIN_CONTRACTS };
    });
    res.json(chain);
  } catch (error) {
    providerError(res, `Option chain ${ticker}`, error);
  }
});

// Current values of particular contracts: /api/options/quotes?contracts=AAPL260116C00150000
app.get('/api/options/quotes', async (req, res) => {
  const wanted = [...new Set(String(req.query.contracts || '').split(','))].map(parseContract).filter(Boolean);
  if (!wanted.length) return res.status(400).json({ error: 'No valid options given.' });
  if (wanted.length > MAX_OPTION_QUOTES) {
    return res.status(400).json({ error: `At most ${MAX_OPTION_QUOTES} options per request.` });
  }

  try {
    const symbols = wanted.map((w) => w.contract).sort();
    const quotes = await cachedEach('optquote', symbols, 30 * 1000, async (missing) => {
      // Every stock trades on the same days, so one busy fund gives the latest and previous trading day
      const market = (await getSnapshots(['SPY'])).get('SPY');
      const tradingDay = market?.DailyBar?.Timestamp?.slice(0, 10) ?? null;
      const previousDay = market?.PrevDailyBar?.Timestamp?.slice(0, 10) ?? null;

      const result = new Map();
      for (let i = 0; i < missing.length; i += 100) {
        for (const snap of await alpaca.getOptionSnapshots(missing.slice(i, i + 100))) {
          result.set(snap.Symbol, {
            contract: snap.Symbol,
            price: optionPrice(snap),
            previousClose: optionPreviousClose(snap, previousDay),
            tradingDay,
          });
        }
      }
      return result;
    }, { staleMs: PRICE_STALE });
    res.json([...quotes.values()]);
  } catch (error) {
    providerError(res, 'Option quotes', error);
  }
});

// Does this contract exist? Checked before saving it.
app.get('/api/options/contracts/:contract', async (req, res) => {
  const parts = parseContract(req.params.contract);
  const notFound = () =>
    res.status(404).json({ error: "That option doesn't exist. Check the strike price and expiration date with your broker." });
  if (!parts) return notFound();

  try {
    const found = await cached(`contract:${parts.contract}`, 60 * 60 * 1000, () =>
      alpaca.sendRequest(`/options/contracts/${parts.contract}`).catch((error) => {
        if (error?.response?.status === 404) return null;
        throw error;
      })
    );
    if (!found) return notFound();
    res.json({ contract: parts.contract });
  } catch (error) {
    console.error(`Option check ${parts.contract}:`, error?.message || error);
    res.status(502).json({ error: "We couldn't check that option just now, so nothing was saved. Please try again." });
  }
});

// Price ÷ earnings over the past 12 months, from Finnhub: /api/pe?symbols=AAPL,KO
// A stock is null if it has no earnings to compare with, and left out if the lookup failed.
const MAX_PE_STOCKS = 50;

app.get('/api/pe', async (req, res) => {
  const symbols = [...new Set(String(req.query.symbols || '').split(',').map(parseTicker).filter(Boolean))];
  if (!symbols.length) return res.status(400).json({ error: 'No valid symbols given.' });
  if (symbols.length > MAX_PE_STOCKS) {
    return res.status(400).json({ error: `At most ${MAX_PE_STOCKS} symbols per request.` });
  }
  if (!process.env.FINNHUB_API_KEY) {
    console.error('FINNHUB_API_KEY not configured');
    return res.status(500).json({ error: 'P/E figures are not configured on the server.' });
  }

  const lookUp = async (symbol) => {
    const metric = await getMetric(symbol);
    const pe = metric.peTTM ?? metric.peBasicExclExtraTTM ?? null;
    return pe > 0 ? pe : null;
  };

  const result = {};
  // A few at a time, since Finnhub limits calls per second
  for (let i = 0; i < symbols.length; i += 10) {
    const batch = symbols.slice(i, i + 10);
    const settled = await Promise.allSettled(batch.map(lookUp));
    settled.forEach((outcome, j) => {
      if (outcome.status === 'fulfilled') result[batch[j]] = outcome.value;
      else console.error(`P/E ${batch[j]}:`, outcome.reason?.message || outcome.reason);
    });
  }
  res.json(result);
});

// Market news from Finnhub
const NEWS_CATEGORIES = new Set(['general', 'merger']);
const MAX_NEWS_STOCKS = 12;

// Finnhub's free plan allows 60 lookups a minute for the whole site. Once one is refused, asking again
// straight away only prolongs it, so the rest wait and use saved answers where there are any.
let finnhubPausedUntil = 0;

async function finnhub(path, params) {
  if (finnhubPausedUntil > Date.now()) throw new Error('Finnhub limit reached, waiting');
  const query = new URLSearchParams({ ...params, token: process.env.FINNHUB_API_KEY });
  const response = await fetch(`https://finnhub.io/api/v1/${path}?${query}`);
  if (response.status === 429) finnhubPausedUntil = Date.now() + 15 * 1000;
  if (!response.ok) throw new Error(`Finnhub API error: ${response.status}`);
  return response.json();
}

const DAY = 24 * 60 * 60 * 1000;
/** For answers that every visitor sees and that are still useful a day late if a provider can't answer */
const SHARED = { shared: true, staleMs: DAY };

/** Date in New York, where these stocks trade, as YYYY-MM-DD */
const marketDate = (daysFromNow = 0) =>
  new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

const lettersOnly = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function finnhubNews(path, params) {
  const articles = await finnhub(path, params);
  return articles.slice(0, 20).map((article) => ({
    id: article.id,
    title: article.headline,
    source: article.source,
    url: article.url,
    image: article.image,
    publishedAt: article.datetime * 1000,
    // Some sources only repeat the headline here
    summary: lettersOnly(article.headline).startsWith(lettersOnly(article.summary)) ? '' : article.summary,
  }));
}

/** The past week's articles about one stock, newest first. */
const getStockNews = (symbol) =>
  cached(
    `news:stock:${symbol}`,
    15 * 60 * 1000,
    () => finnhubNews('company-news', { symbol, from: marketDate(-7), to: marketDate() }),
    SHARED
  );

/** One trading week's articles about a stock, for the weekly email. */
const getWeekNews = (symbol, { monday, friday }) =>
  cached(
    `news:week:${symbol}:${friday}`,
    60 * 60 * 1000,
    () => finnhubNews('company-news', { symbol, from: monday, to: friday }),
    SHARED
  );

// News about particular stocks: /api/news/stocks?symbols=AAPL,KO
app.get('/api/news/stocks', async (req, res) => {
  const symbols = [...new Set(String(req.query.symbols || '').split(',').map(parseTicker).filter(Boolean))];
  if (!symbols.length) return res.status(400).json({ error: 'No valid symbols given.' });
  if (symbols.length > MAX_NEWS_STOCKS) {
    return res.status(400).json({ error: `At most ${MAX_NEWS_STOCKS} symbols per request.` });
  }
  if (!process.env.FINNHUB_API_KEY) {
    console.error('FINNHUB_API_KEY not configured');
    return res.status(500).json({ error: 'News is not configured on the server.' });
  }

  const results = await Promise.allSettled(symbols.map(getStockNews));
  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) console.error(`Stock news: ${failed.length} of ${symbols.length} failed:`, failed[0].reason);
  if (failed.length === symbols.length) {
    return res.status(502).json({ error: 'News is temporarily unavailable. Please try again shortly.' });
  }

  // An article about two of the stocks is listed once, with both tickers
  const byUrl = new Map();
  results.forEach((result, i) => {
    // A few from each, so one busy stock doesn't crowd out the rest
    for (const article of (result.value || []).slice(0, 6)) {
      const seen = byUrl.get(article.url);
      if (seen) seen.symbols.push(symbols[i]);
      else byUrl.set(article.url, { ...article, symbols: [symbols[i]] });
    }
  });
  res.json([...byUrl.values()].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 30));
});

app.get('/api/news', async (req, res) => {
  const category = NEWS_CATEGORIES.has(req.query.category) ? req.query.category : 'general';
  if (!process.env.FINNHUB_API_KEY) {
    console.error('FINNHUB_API_KEY not configured');
    return res.status(500).json({ error: 'News is not configured on the server.' });
  }

  try {
    const news = await cached(`news:${category}`, 5 * 60 * 1000, () => finnhubNews('news', { category }), SHARED);
    res.json(news);
  } catch (error) {
    console.error('Error fetching news:', error?.message || error);
    res.status(502).json({ error: 'News is temporarily unavailable. Please try again shortly.' });
  }
});

const callDatabase = (name, token) =>
  fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });

const LIMIT_MESSAGES = {
  hour: "You've reached the number of AI questions you can ask in an hour. Please try again later.",
  day: "You've reached the number of AI questions you can ask in a day. Please try again tomorrow.",
  site: 'The research assistant has answered as many questions as it can today. Please try again tomorrow.',
};

// Vercel runs several copies of this server, so the counts that hold are kept in the database: per person
// and for the whole site, which caps the bill. The limits are set in supabase/ready-for-many-users.sql.
async function limitChatQuestions(req, res, next) {
  try {
    const response = await callDatabase('use_assistant_question', req.user.token);
    if (response.ok) {
      const verdict = await response.json();
      if (verdict === 'ok') return next();
      return res.status(429).json({ error: LIMIT_MESSAGES[verdict] || LIMIT_MESSAGES.hour });
    }
    if (response.status !== 404) throw new Error(`Supabase ${response.status}`);

    // Until that file has been run, only the earlier hourly count per person exists
    const count = await callDatabase('count_assistant_question', req.user.token);
    if (!count.ok) throw new Error(`Supabase ${count.status}`);
    if ((await count.json()) > CHAT_LIMIT_PER_HOUR) return res.status(429).json({ error: LIMIT_MESSAGES.hour });
    next();
  } catch (error) {
    // Each question costs money, so none are answered while they can't be counted
    console.error('Question count unavailable:', error.message);
    res.status(503).json({ error: 'The research assistant is unavailable right now. Please try again shortly.' });
  }
}

const MAX_HISTORY_TURNS = 10;

/** Earlier turns sent by the app, cut to a sensible size and starting with a question. */
function cleanHistory(raw) {
  const turns = (Array.isArray(raw) ? raw : [])
    .filter((t) => (t?.role === 'user' || t?.role === 'assistant') && typeof t.content === 'string' && t.content.trim())
    .slice(-MAX_HISTORY_TURNS)
    .map((t) => ({ role: t.role, content: t.content.trim().slice(0, 8000) }));
  while (turns.length && turns[0].role !== 'user') turns.shift();
  return turns;
}

// Company figures (P/E, dividend, next earnings) for the Analysis page. Null for most funds.
async function getCompany(ticker) {
  const [facts, calendar] = await Promise.all([
    getCompanyFacts(ticker),
    cached(
      `earnings:${ticker}`,
      12 * 60 * 60 * 1000,
      () => finnhub('calendar/earnings', { symbol: ticker, from: marketDate(), to: marketDate(120) }),
      SHARED
    ).catch((error) => {
      console.error(`Earnings date ${ticker}:`, error.message);
      return null;
    }),
  ]);
  return shapeCompany({ ...facts, calendar }, marketDate());
}

/** Finnhub's figures for one stock. The yearly history it also sends is large, so it's dropped. */
const getMetric = (symbol) =>
  cached(
    `metric:${symbol}`,
    12 * 60 * 60 * 1000,
    async () => pickMetrics((await finnhub('stock/metric', { symbol, metric: 'all' })).metric),
    SHARED
  );

// Both are needed: without the profile the currency is unknown, and the metrics hold the figures
async function getCompanyFacts(ticker) {
  const [profile, metric] = await Promise.all([
    cached(`profile:${ticker}`, 7 * DAY, () => finnhub('stock/profile2', { symbol: ticker }), SHARED),
    getMetric(ticker),
  ]);
  return { profile, metric: { metric } };
}

const MAX_COMPANIES = 25;

// Industry and dividend for several stocks: /api/companies?symbols=AAPL,KO
app.get('/api/companies', async (req, res) => {
  const symbols = [...new Set(String(req.query.symbols || '').split(',').map(parseTicker).filter(Boolean))];
  if (!symbols.length) return res.status(400).json({ error: 'No valid symbols given.' });
  if (symbols.length > MAX_COMPANIES) {
    return res.status(400).json({ error: `At most ${MAX_COMPANIES} symbols per request.` });
  }

  const companies = {};
  const missing = [];
  // A few at a time. Finnhub's free plan allows 60 lookups a minute, so stop once one is refused:
  // what was found is kept for a day, and trying again picks up the rest.
  for (let i = 0; i < symbols.length; i += 5) {
    const batch = symbols.slice(i, i + 5);
    if (missing.length) {
      missing.push(...batch);
      continue;
    }
    const results = await Promise.allSettled(batch.map(getCompanyFacts));
    results.forEach((result, n) => {
      if (result.status === 'rejected') {
        console.error(`Company facts ${batch[n]}:`, result.reason.message);
        missing.push(batch[n]);
      } else {
        const { industry, dividendPerShare } = readFigures(result.value, marketDate());
        companies[batch[n]] = { industry, dividendPerShare };
      }
    });
  }
  if (missing.length === symbols.length) {
    return res.status(502).json({ error: "Company figures couldn't be loaded. Please wait a minute and try again." });
  }
  res.json({ companies, missing });
});

app.get('/api/company/:ticker', async (req, res) => {
  const ticker = parseTicker(req.params.ticker);
  if (!ticker) return res.status(400).json({ error: 'That does not look like a ticker symbol.' });
  try {
    res.json({ company: await getCompany(ticker) });
  } catch (error) {
    console.error(`Company ${ticker}:`, error.message);
    res.status(502).json({ error: "Company figures couldn't be loaded. Please try again shortly." });
  }
});

// Searching directly, instead of from code Claude runs, is what makes answers name the pages they use
const webSearch = (maxUses) => ({
  type: 'web_search_20260318',
  name: 'web_search',
  max_uses: maxUses,
  allowed_callers: ['direct'],
});

const SUMMARY_TTL = 12 * 60 * 60 * 1000;

async function writeSummary(ticker) {
  const [asset, snaps, company, news] = await Promise.all([
    getAssetInfo(ticker),
    getSnapshots([ticker]),
    getCompany(ticker).catch(() => null), // the summary can still be written from its searches
    getStockNews(ticker).catch(() => []),
  ]);
  if (!asset) return null;
  const quote = quoteFromSnapshot(ticker, snaps.get(ticker));
  const messages = [
    { role: 'user', content: summaryRequest({ ticker, name: asset.name, price: quote.price, company, news, today: marketDate() }) },
  ];

  const content = [];
  let response;
  // A long search can pause; sending the answer so far lets it carry on
  for (let turn = 0; turn < 3; turn++) {
    response = await anthropic.beta.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: SUMMARY_SYSTEM,
      messages,
      tools: [webSearch(3)],
    });
    content.push(...response.content);
    if (response.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: response.content });
  }
  const summary = response.stop_reason === 'end_turn' ? readSummary(content) : null;
  if (!summary) throw new Error(`no usable summary (${response.stop_reason})`);
  return { ...summary, writtenAt: new Date().toISOString() };
}

// Written summary of one stock. Everyone gets the same text, so a saved copy is reused and isn't counted.
app.post(
  '/api/summary/:ticker',
  async (req, res, next) => {
    const ticker = parseTicker(req.params.ticker);
    if (!ticker) return res.status(400).json({ error: 'That does not look like a ticker symbol.' });
    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(500).json({ error: 'Summaries are not configured on the server.' });
    }
    const saved = await findSaved(`summary:${ticker}`, true);
    if (isFresh(saved)) return res.json(saved.value);
    req.ticker = ticker;
    next();
  },
  chatRateLimit,
  limitChatQuestions,
  async (req, res) => {
    try {
      // Several people asking about one stock at the same moment share one summary
      const summary = await cached(`summary:${req.ticker}`, SUMMARY_TTL, () => writeSummary(req.ticker), { shared: true });
      if (!summary) return res.status(404).json({ error: `No stock found for ${req.ticker}.` });
      res.json(summary);
    } catch (error) {
      console.error(`Summary ${req.ticker}:`, error?.message || error);
      if (error instanceof Anthropic.RateLimitError) {
        return res.status(503).json({ error: 'Summaries are busy right now. Please try again in a minute.' });
      }
      res.status(502).json({ error: "The summary couldn't be written. Please try again later." });
    }
  }
);

// AI assistant
app.post(
  '/api/chat',
  chatRateLimit,
  (req, res, next) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) return res.status(400).json({ error: 'Please type a question.' });
    if (message.length > 4000) return res.status(400).json({ error: 'Please keep questions under 4,000 characters.' });

    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(500).json({ error: 'The AI assistant is not configured on the server.' });
    }
    next();
  },
  limitChatQuestions, // after the checks above, so a rejected question isn't counted
  async (req, res) => {
    const message = req.body.message.trim();
    try {
      const response = await anthropic.beta.messages.create({
        model: 'claude-sonnet-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: `You are an educational market research assistant for experienced individual investors.

- Use web search for current prices, news, earnings and other recent facts, and cite your sources.
- Explain in plain English. Define jargon the first time you use it.
- Present balanced analysis: the case for, the case against, and the key risks.
- You provide education and research, not personalized financial advice. Do not tell the user to buy or sell a specific security; help them understand the factors so they can decide.`,
        messages: [...cleanHistory(req.body.history), { role: 'user', content: message }],
        tools: [webSearch(5)],
      });

      if (response.stop_reason === 'refusal') {
        return res.json({ response: "I can't help with that request. Try asking about a company, a market trend, or an investing concept." });
      }

      const finalText = answerText(response.content);
      const sources = citedSources(response.content)
        .map(({ url, title }) => `- [${title.replace(/[[\]\\]/g, '')}](<${url.replace(/[<>\s]/g, encodeURIComponent)}>)`)
        .join('\n');
      res.json({
        response:
          (finalText && sources ? `${finalText}\n\n**Sources**\n\n${sources}` : finalText) ||
          "I couldn't put together a complete answer. Please try rephrasing your question.",
      });
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) {
        console.error('Anthropic rate limit:', error.message);
        return res.status(503).json({ error: 'The AI assistant is busy right now. Please try again in a minute.' });
      }
      if (error instanceof Anthropic.APIError) {
        console.error(`Anthropic API error ${error.status}:`, error.message);
      } else {
        console.error('Error in chat:', error);
      }
      res.status(502).json({ error: 'The AI assistant is unavailable right now. Please try again later.' });
    }
  }
);

// Errors not handled by a route (for example a blocked origin)
app.use((err, req, res, next) => {
  if (err?.message === 'Origin not allowed') {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

module.exports = app;
