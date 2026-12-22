import { supabase } from '../lib/supabase';

export interface Position {
  id?: string;
  portfolio_id?: string;
  ticker: string;
  shares: number;
  avgCost: number;
  currentPrice?: number;
}

export interface Portfolio {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

const LOAD_FAILED = "Your portfolio couldn't be loaded. Please try again.";

/**
 * The user's portfolio, created on the first visit. Throws if it can't be loaded, so a failure never
 * looks like an empty portfolio.
 */
export const getDefaultPortfolio = async (): Promise<Portfolio> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');

  const { data, error } = await supabase
    .from('portfolios')
    .select('*')
    .eq('user_id', session.user.id)
    .order('created_at')
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Error fetching portfolio:', error);
    throw new Error(LOAD_FAILED);
  }
  if (data) return data;

  const created = await supabase
    .from('portfolios')
    .insert([{ user_id: session.user.id, name: 'My Portfolio' }])
    .select()
    .single();
  if (created.error) {
    console.error('Error creating portfolio:', created.error);
    throw new Error(LOAD_FAILED);
  }
  return created.data;
};

// Get all positions for a portfolio
export const getPositions = async (portfolioId: string): Promise<Position[]> => {
  const { data, error } = await supabase
    .from('positions')
    .select('*')
    .eq('portfolio_id', portfolioId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching positions:', error);
    throw new Error(LOAD_FAILED);
  }

  return data.map(pos => ({
    id: pos.id,
    portfolio_id: pos.portfolio_id,
    ticker: pos.ticker,
    shares: Number(pos.shares),
    avgCost: Number(pos.avg_cost),
  }));
};

/** Adds several positions at once. Either all of them are saved or none. */
export const addPositions = async (
  portfolioId: string,
  positions: { ticker: string; shares: number; avgCost: number }[]
): Promise<boolean> => {
  const { error } = await supabase.from('positions').insert(
    positions.map((p) => ({
      portfolio_id: portfolioId,
      ticker: p.ticker,
      shares: p.shares,
      avg_cost: p.avgCost,
    }))
  );
  if (error) {
    console.error('Error adding positions:', error);
    return false;
  }
  return true;
};

// Add a new position
export const addPosition = async (
  portfolioId: string,
  ticker: string,
  shares: number,
  avgCost: number
): Promise<Position | null> => {
  const { data, error } = await supabase
    .from('positions')
    .insert([
      {
        portfolio_id: portfolioId,
        ticker: ticker.toUpperCase(),
        shares,
        avg_cost: avgCost,
      },
    ])
    .select()
    .single();

  if (error) {
    console.error('Error adding position:', error);
    return null;
  }

  return {
    id: data.id,
    portfolio_id: data.portfolio_id,
    ticker: data.ticker,
    shares: Number(data.shares),
    avgCost: Number(data.avg_cost),
  };
};

/** Total shares and average cost per share when several lots of one stock are put together. */
export const combineLots = (lots: { shares: number; avgCost: number }[]) => {
  const shares = lots.reduce((sum, lot) => sum + lot.shares, 0);
  const cost = lots.reduce((sum, lot) => sum + lot.shares * lot.avgCost, 0);
  // Rounding only removes floating point noise such as 0.30000000000000004
  return { shares: Number(shares.toFixed(6)), avgCost: shares > 0 ? Number((cost / shares).toFixed(4)) : 0 };
};

/**
 * Saves the combined values on `keep` and takes the positions merged into it off the list.
 * If the second step fails, `keep` gets its old values back so no shares are counted twice.
 */
export const mergePositions = async (
  keep: Position,
  combined: { ticker: string; shares: number; avgCost: number },
  merged: Position[]
): Promise<boolean> => {
  if (!(await updatePosition(keep.id!, combined.shares, combined.avgCost, combined.ticker))) return false;
  if (merged.length === 0) return true;

  const { error } = await supabase
    .from('positions')
    .delete()
    .in('id', merged.map((p) => p.id!));

  if (error) {
    console.error('Error merging positions:', error);
    await updatePosition(keep.id!, keep.shares, keep.avgCost, keep.ticker);
    return false;
  }
  return true;
};

// Update a position. The ticker only changes when one is given.
export const updatePosition = async (
  positionId: string,
  shares: number,
  avgCost: number,
  ticker?: string
): Promise<boolean> => {
  const { error } = await supabase
    .from('positions')
    .update({
      shares,
      avg_cost: avgCost,
      ...(ticker ? { ticker } : {}),
    })
    .eq('id', positionId);

  if (error) {
    console.error('Error updating position:', error);
    return false;
  }

  return true;
};

// Delete a position
export const deletePosition = async (positionId: string): Promise<boolean> => {
  const { error } = await supabase
    .from('positions')
    .delete()
    .eq('id', positionId);

  if (error) {
    console.error('Error deleting position:', error);
    return false;
  }

  return true;
};