import axios, { AxiosError } from 'axios';
import { supabase } from '../lib/supabase';
import type { OptionType } from '../lib/options';

const API_BASE_URL = (import.meta as any).env.VITE_APP_API_URL || '/api';

const client = axios.create({ baseURL: API_BASE_URL, timeout: 90000 });

// Send the signed-in user's session token with every request
client.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) {
    config.headers = config.headers || {};
    (config.headers as any).Authorization = `Bearer ${token}`;
  }
  return config;
});

/** Error with a message that is safe to show to users. */
export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function toApiError(error: unknown): ApiError {
  const err = error as AxiosError<{ error?: string }>;
  const status = err.response?.status;
  const serverMessage = err.response?.data?.error;
  if (serverMessage) return new ApiError(serverMessage, status);
  if (status === 401) return new ApiError('Please sign in again.', status);
  if (!err.response) return new ApiError('Could not reach the server. Check your connection and try again.');
  return new ApiError('Something went wrong. Please try again.', status);
}

async function get<T>(url: string, params?: Record<string, string>): Promise<T> {
  try {
    const response = await client.get<T>(url, { params });
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export interface Quote {
  symbol: string;
  name?: string;
  exchange?: string;
  price: number | null;
  previousClose: number | null;
  change: number | null;
  /** Fraction: 0.012 means +1.2% */
  changePercent: number | null;
  volume: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  avgVolume: number | null;
  /** Fraction, price change only: 0.12 means +12% */
  fiftyTwoWeekReturn: number | null;
  asOf: string | null;
}

export interface PricePoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Averages of the last 20 and 50 points, and Bollinger bands. Null if the stock is too new to have them. */
  sma20: number | null;
  sma50: number | null;
  bandUpper: number | null;
  bandLower: number | null;
}

export interface Mover {
  symbol: string;
  price: number;
  change: number;
  /** Percentage: 5.4 means +5.4% */
  changePercent: number;
}

export interface Sector {
  symbol: string;
  name: string;
  /** Percentage: 1.2 means +1.2% */
  changePercent: number;
}

export interface NewsArticle {
  id: number;
  title: string;
  source: string;
  url: string;
  image: string;
  publishedAt: number;
  summary: string;
  /** Tickers the article is about, on news for particular stocks */
  symbols?: string[];
}

export interface SymbolMatch {
  symbol: string;
  name: string;
  exchange: string;
}

/** Real US stocks and funds matching a partial ticker or company name. */
export const searchSymbols = (query: string) => get<SymbolMatch[]>('/symbols', { q: query });

/** Looks up one ticker exactly. Throws an ApiError with a message to show if it doesn't exist. */
export const checkTicker = (ticker: string) => get<SymbolMatch>(`/symbols/${encodeURIComponent(ticker.trim())}`);

/** The real US stocks and funds among these tickers, each with our spelling of it: BRKB is BRK.B */
export const checkTickers = async (tickers: string[]): Promise<Record<string, string>> => {
  try {
    const response = await client.post<{ known: Record<string, string> }>('/symbols/check', { symbols: tickers });
    return response.data.known;
  } catch (error) {
    throw toApiError(error);
  }
};

export const fetchStockQuote = (ticker: string) =>
  get<Quote>(`/quote/${encodeURIComponent(ticker)}`);

export const fetchQuotes = (tickers: string[]) =>
  get<Quote[]>('/quotes', { symbols: tickers.join(',') });

export const fetchStockData = (ticker: string, timeRange: string) =>
  get<PricePoint[]>(`/historical/${encodeURIComponent(ticker)}`, { range: timeRange });

export const fetchMovers = () =>
  get<{ gainers: Mover[]; losers: Mover[]; lastUpdated: string | null }>('/market/movers');

export const fetchSectors = () => get<Sector[]>('/market/sectors');

/** Dates on which a stock's options expire, soonest first. Empty if it has no options. */
export const fetchExpirations = (ticker: string) =>
  get<string[]>(`/options/expirations/${encodeURIComponent(ticker)}`);

export interface ChainContract {
  contract: string;
  expiry: string;
  strike: number;
  /** Prices are per share; one contract covers 100 shares */
  bid: number | null;
  ask: number | null;
  /** Negative for puts */
  delta: number | null;
  /** Fraction: 0.25 means 25% */
  iv: number | null;
}

export interface OptionChainData {
  underlyingPrice: number | null;
  contracts: ChainContract[];
  /** True if there were too many to send them all */
  truncated: boolean;
}

export const fetchOptionChain = (ticker: string, type: OptionType, from: string, to: string) =>
  get<OptionChainData>(`/options/chain/${encodeURIComponent(ticker)}`, { type, from, to });

export interface OptionQuote {
  contract: string;
  price: number | null;
  /** Close on the trading day before `tradingDay`, or null if it didn't trade that day */
  previousClose: number | null;
  tradingDay: string | null;
}

export const fetchOptionQuotes = (contracts: string[]) =>
  get<OptionQuote[]>('/options/quotes', { contracts: contracts.join(',') });

/** Throws an ApiError with a message to show if the contract doesn't exist. */
export const checkContract = (contract: string) => get<{ contract: string }>(`/options/contracts/${contract}`);

/** The server looks up P/E for at most this many stocks at once */
export const MAX_PE_STOCKS = 50;

/** P/E by ticker. Null means no earnings to compare with; a missing ticker means the lookup failed. */
export const fetchPriceEarnings = (tickers: string[]) =>
  get<Record<string, number | null>>('/pe', { symbols: tickers.join(',') });

export interface MarketClock {
  isOpen: boolean;
  nextOpen: string;
  nextClose: string;
  timestamp: string;
}

export const fetchMarketClock = () => get<MarketClock>('/market/clock');

export const fetchNews = (category = 'general') => get<NewsArticle[]>('/news', { category });

/** The server looks up news for at most this many stocks at once */
export const MAX_NEWS_STOCKS = 12;

export const fetchStockNews = (tickers: string[]) =>
  get<NewsArticle[]>('/news/stocks', { symbols: tickers.join(',') });

export interface Company {
  industry: string | null;
  website: string | null;
  /** Currency the company reports in. Money amounts below are null unless it's US dollars. */
  currency: string | null;
  marketCap: number | null;
  pe: number | null;
  eps: number | null;
  /** Dollars per share per year */
  dividendPerShare: number | null;
  beta: number | null;
  nextEarnings: { date: string; when: 'before' | 'after' | null } | null;
}

/** Null when there are no company figures, which is normal for funds */
export const fetchCompany = async (ticker: string) =>
  (await get<{ company: Company | null }>(`/company/${encodeURIComponent(ticker)}`)).company;

export interface CompanyBasics {
  /** Null for funds */
  industry: string | null;
  /** Dollars per share per year. Null when unknown. */
  dividendPerShare: number | null;
}

/** The server looks up at most this many companies at once */
export const MAX_COMPANIES = 25;

/** Industry and dividend for several stocks. `missing` lists those that couldn't be looked up right now. */
export const fetchCompanies = (tickers: string[]) =>
  get<{ companies: Record<string, CompanyBasics>; missing: string[] }>('/companies', { symbols: tickers.join(',') });

export interface StockSummary {
  /** Markdown with one heading per section */
  text: string;
  sources: { url: string; title: string }[];
  writtenAt: string;
}

export const writeStockSummary = async (ticker: string): Promise<StockSummary> => {
  try {
    // Searching and writing can take a minute or more
    const response = await client.post<StockSummary>(`/summary/${encodeURIComponent(ticker)}`, {}, { timeout: 120000 });
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
};

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Recent turns are enough for follow-up questions, and keep long conversations affordable */
const HISTORY_TURNS = 10;

export const chatWithAI = async (message: string, history: ChatTurn[] = []): Promise<{ response: string }> => {
  try {
    const response = await client.post<{ response: string }>('/chat', {
      message,
      history: history.slice(-HISTORY_TURNS),
    });
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
};

/** The weekly email about the user's own stocks, as it looks for the last full week. */
export const getWeeklyEmailPreview = () => get<{ subject: string; html: string }>('/weekly-email/preview');

/** Sends that email to the user's own address now. */
export async function sendWeeklyEmailTest(): Promise<{ sentTo: string }> {
  try {
    return (await client.post<{ sentTo: string }>('/weekly-email/test')).data;
  } catch (error) {
    throw toApiError(error);
  }
}
