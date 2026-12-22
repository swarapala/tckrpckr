// Option arithmetic. Everything here is plain calculation on data loaded elsewhere.
//
// Definitions: a sold put is backed by cash of strike × 100, and a covered call by the 100 shares it covers,
// at their current price.

export type OptionType = 'put' | 'call';
export type OptionSide = 'bought' | 'sold';

export const SHARES_PER_CONTRACT = 100;
/** A price within this fraction of the strike counts as near the money */
export const NEAR_MONEY = 0.01;

export interface OptionPosition {
  id: string;
  ticker: string;
  type: OptionType;
  side: OptionSide;
  strike: number;
  /** YYYY-MM-DD, like the other dates */
  expiry: string;
  contracts: number;
  /** Per share, when opened */
  premium: number;
  openedOn: string;
  closedOn: string | null;
  /** Per share, when closed. 0 if it expired worthless. */
  closePrice: number | null;
}

export interface ShareHolding {
  ticker: string;
  shares: number;
  avgCost: number;
}

/** Today's date in New York, where the options trade. */
export const marketToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

export const daysUntil = (date: string, today = marketToday()) =>
  Math.round((Date.parse(date) - Date.parse(today)) / (24 * 60 * 60 * 1000));

export const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

/** The standard contract symbol, such as AAPL260116C00150000. */
export const contractSymbol = (o: Pick<OptionPosition, 'ticker' | 'type' | 'strike' | 'expiry'>) =>
  o.ticker.toUpperCase().replace(/[.-]/, '') +
  o.expiry.slice(2).replace(/-/g, '') +
  (o.type === 'call' ? 'C' : 'P') +
  String(Math.round(o.strike * 1000)).padStart(8, '0');

export const inTheMoney = (type: OptionType, strike: number, price: number) =>
  type === 'call' ? price > strike : price < strike;

export const nearTheMoney = (strike: number, price: number) => Math.abs(price - strike) / strike <= NEAR_MONEY;

/** Premium as a fraction of what backs the option: the strike for a put, the share price for a covered call. */
export const premiumReturn = (type: OptionType, strike: number, sharePrice: number, premium: number) =>
  premium / (type === 'put' ? strike : sharePrice);

/** Scales a return to a year. Options expiring today count as one day. */
export const annualized = (fraction: number, days: number) => (fraction * 365) / Math.max(days, 1);

export const isOpen = (o: OptionPosition) => o.closedOn == null;
/** Past its expiration date, but the user hasn't recorded how it ended. */
export const isExpired = (o: OptionPosition, today = marketToday()) => isOpen(o) && o.expiry < today;
export const isActive = (o: OptionPosition, today = marketToday()) => isOpen(o) && o.expiry >= today;

/** What the holder gains when the option's price moves from `from` to `to`. Sellers gain when it falls. */
const gain = (o: OptionPosition, from: number, to: number) =>
  (o.side === 'bought' ? to - from : from - to) * o.contracts * SHARES_PER_CONTRACT;

export interface StockPrice {
  price: number | null;
  /** Dollars per share since the previous close */
  change: number | null;
}

export interface OptionPrice {
  price: number | null;
  previousClose: number | null;
  tradingDay: string | null;
}

export const openGain = (o: OptionPosition, quote?: OptionPrice) =>
  quote?.price != null ? gain(o, o.premium, quote.price) : null;

export const closedGain = (o: OptionPosition) => (o.closePrice != null ? gain(o, o.premium, o.closePrice) : 0);

export const dayGain = (o: OptionPosition, quote?: OptionPrice) => {
  if (quote?.price == null) return null;
  // One opened today has only moved since it was opened
  const from = quote.tradingDay && o.openedOn >= quote.tradingDay ? o.premium : quote.previousClose;
  return from != null ? gain(o, from, quote.price) : null;
};

/** A total is only known if every part of it is. */
const sumKnown = (parts: (number | null)[]) =>
  parts.reduce<number | null>((sum, part) => (sum == null || part == null ? null : sum + part), 0);

export interface TickerSummary {
  ticker: string;
  price: number | null;
  shares: number;
  active: OptionPosition[];
  expired: OptionPosition[];
  closed: OptionPosition[];
  /** Contracts, not entries */
  putsBought: number;
  putsSold: number;
  callsBought: number;
  callsSold: number;
  /** Negative when more calls are sold than the shares cover */
  coveredCallsLeft: number;
  /** Null when a price is missing */
  dayGain: number | null;
  totalGain: number | null;
  realized: number;
  /** Contracts in the money, and within 1% of the strike. Null without a stock price. */
  inMoney: number | null;
  nearMoney: number | null;
}

export function summarizeByTicker(
  holdings: ShareHolding[],
  options: OptionPosition[],
  stockPrices: Map<string, StockPrice>,
  optionPrices: Map<string, OptionPrice>,
  today = marketToday()
): TickerSummary[] {
  const tickers = [...new Set([...holdings, ...options].map((p) => p.ticker.toUpperCase()))].sort();

  return tickers.map((ticker) => {
    const lots = holdings.filter((h) => h.ticker.toUpperCase() === ticker);
    const own = options.filter((o) => o.ticker.toUpperCase() === ticker);
    const active = own.filter((o) => isActive(o, today));
    const expired = own.filter((o) => isExpired(o, today));
    const closed = own.filter((o) => !isOpen(o));

    // Rounding only removes floating point noise, which could turn 100 shares into 99.99999
    const shares = Number(lots.reduce((sum, l) => sum + l.shares, 0).toFixed(6));
    const { price = null, change = null } = stockPrices.get(ticker) ?? {};
    const quoteFor = (o: OptionPosition) => optionPrices.get(contractSymbol(o));
    const count = (list: OptionPosition[]) => list.reduce((sum, o) => sum + o.contracts, 0);
    const countOf = (type: OptionType, side: OptionSide) =>
      count(active.filter((o) => o.type === type && o.side === side));

    const callsSold = countOf('call', 'sold');
    const realized = closed.reduce((sum, o) => sum + closedGain(o), 0);
    const openShares = lots.map((l) => (price != null ? (price - l.avgCost) * l.shares : null));

    return {
      ticker,
      price,
      shares,
      active,
      expired,
      closed,
      putsBought: countOf('put', 'bought'),
      putsSold: countOf('put', 'sold'),
      callsBought: countOf('call', 'bought'),
      callsSold,
      coveredCallsLeft: Math.floor(shares / SHARES_PER_CONTRACT) - callsSold,
      dayGain: sumKnown([
        shares ? (change != null ? change * shares : null) : 0,
        ...active.map((o) => dayGain(o, quoteFor(o))),
      ]),
      totalGain: sumKnown([
        realized,
        ...openShares,
        ...active.map((o) => openGain(o, quoteFor(o))),
        ...expired.map(() => null), // unknown until the user records how it ended
      ]),
      realized,
      inMoney: price != null ? count(active.filter((o) => inTheMoney(o.type, o.strike, price))) : null,
      nearMoney: price != null ? count(active.filter((o) => nearTheMoney(o.strike, price))) : null,
    };
  });
}

export interface Exercise {
  shares: number;
  /** Dollars received (positive) or paid (negative) */
  cash: number;
}

/** What changes hands if these options are all exercised at their strikes. */
export const exercise = (options: OptionPosition[]): Exercise =>
  options.reduce(
    (total, o) => {
      // Shares arrive when you exercise a call you bought, or a put you sold is exercised
      const buying = (o.type === 'call') === (o.side === 'bought');
      const shares = o.contracts * SHARES_PER_CONTRACT * (buying ? 1 : -1);
      return { shares: total.shares + shares, cash: total.cash - shares * o.strike };
    },
    { shares: 0, cash: 0 }
  );

export interface Scenario {
  /** Shares held afterwards, by ticker */
  sharesAfter: Map<string, number>;
  sharesValue: number;
  cash: number;
  total: number;
}

/** Share value plus cash moved if the chosen options are exercised, at today's prices. Skips tickers without a price. */
export function scenario(summaries: TickerSummary[], types: OptionType[]): Scenario {
  const sharesAfter = new Map<string, number>();
  let sharesValue = 0;
  let cash = 0;
  for (const s of summaries) {
    if (s.price == null) continue;
    const moved = exercise(s.active.filter((o) => types.includes(o.type)));
    const after = s.shares + moved.shares;
    sharesAfter.set(s.ticker, after);
    sharesValue += after * s.price;
    cash += moved.cash;
  }
  return { sharesAfter, sharesValue, cash, total: sharesValue + cash };
}
