import { supabase } from '../lib/supabase';
import type { OptionPosition, ShareHolding } from '../lib/options';

const COLUMNS = 'id, ticker, type, side, strike, expiry, contracts, premium, opened_on, closed_on, close_price';

/** The table is created by supabase/options.sql. Until that has been run, options can't be saved. */
export class OptionsNotSetUp extends Error {}

const isMissingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

const fromRow = (row: any): OptionPosition => ({
  id: row.id,
  ticker: row.ticker,
  type: row.type,
  side: row.side,
  strike: Number(row.strike),
  expiry: row.expiry,
  contracts: row.contracts,
  premium: Number(row.premium),
  openedOn: row.opened_on,
  closedOn: row.closed_on,
  closePrice: row.close_price == null ? null : Number(row.close_price),
});

/** Every option the user has entered, open and closed. */
export const getOptionPositions = async (): Promise<OptionPosition[]> => {
  const { data, error } = await supabase
    .from('option_positions')
    .select(COLUMNS)
    .order('expiry')
    .order('strike');
  if (error) {
    console.error('Error fetching options:', error);
    throw isMissingTable(error.code) ? new OptionsNotSetUp() : new Error("Your options couldn't be loaded.");
  }
  return data.map(fromRow);
};

/** Shares from the Portfolio page. Throws instead of returning none, so a failure never looks like owning no shares. */
export const getShareHoldings = async (userId: string): Promise<ShareHolding[]> => {
  const portfolios = await supabase.from('portfolios').select('id').eq('user_id', userId);
  if (portfolios.error) {
    console.error('Error fetching portfolio:', portfolios.error);
    throw new Error("Your shares couldn't be loaded.");
  }
  if (!portfolios.data.length) return [];

  const { data, error } = await supabase
    .from('positions')
    .select('ticker, shares, avg_cost')
    .in('portfolio_id', portfolios.data.map((p) => p.id));
  if (error) {
    console.error('Error fetching positions:', error);
    throw new Error("Your shares couldn't be loaded.");
  }
  return data.map((p) => ({ ticker: p.ticker, shares: Number(p.shares), avgCost: Number(p.avg_cost) }));
};

export type OptionDraft = Omit<OptionPosition, 'id' | 'closedOn' | 'closePrice'>;

/** Adds an option, or saves changes to an existing one when an id is given. */
export const saveOption = async (draft: OptionDraft, id?: string): Promise<boolean> => {
  const row = {
    ticker: draft.ticker,
    type: draft.type,
    side: draft.side,
    strike: draft.strike,
    expiry: draft.expiry,
    contracts: draft.contracts,
    premium: draft.premium,
    opened_on: draft.openedOn,
  };
  const table = supabase.from('option_positions');
  const { error } = id ? await table.update(row).eq('id', id) : await table.insert([row]);
  if (error) console.error('Error saving option:', error);
  return !error;
};

/** Records how some or all contracts ended. `price` is per share, 0 if they expired worthless. */
export const closeOption = async (id: string, contracts: number, price: number, closedOn: string): Promise<boolean> => {
  const { error } = await supabase.rpc('close_option', {
    p_id: id,
    p_contracts: contracts,
    p_price: price,
    p_closed_on: closedOn,
  });
  if (error) console.error('Error closing option:', error);
  return !error;
};

export const deleteOption = async (id: string): Promise<boolean> => {
  const { error } = await supabase.from('option_positions').delete().eq('id', id);
  if (error) console.error('Error deleting option:', error);
  return !error;
};
