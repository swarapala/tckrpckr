import { combineLots } from '../services/portfolio';

export interface ImportedPosition {
  ticker: string;
  shares: number;
  avgCost: number;
}

export interface SkippedRow {
  /** What the file calls it */
  name: string;
  reason: string;
}

export interface CsvResult {
  positions: ImportedPosition[];
  skipped: SkippedRow[];
}

/** Splits CSV text into rows of cells. Handles quoted cells with commas, quotes and line breaks in them. */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '');
  const firstLines = input.split(/\r?\n/, 30).join('\n');
  const count = (d: string) => firstLines.split(d).length;
  const delimiter = count('\t') > count(',') ? '\t' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (input[i + 1] === '"') cell += input[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      cell = '';
      quoted = true;
    } else if (c === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (c === '\n') {
      rows.push([...row, cell.trim()]);
      row = [];
      cell = '';
    } else if (c !== '\r') {
      cell += c;
    }
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows;
}

// Column names used by common brokers, compared without case, spaces or punctuation
const COLUMNS = {
  ticker: ['symbol', 'ticker', 'tickersymbol', 'stocksymbol', 'instrument', 'symbolcusip'],
  shares: ['quantity', 'qty', 'shares', 'qtyquantity', 'numberofshares', 'sharesowned', 'currentquantity'],
  avgCost: [
    'averagecostbasis', 'averagecost', 'avgcost', 'averageprice', 'avgprice', 'averagecostpershare', 'avgcostpershare',
    'costpershare', 'costshare', 'costbasispershare', 'costbasisshare', 'unitcost', 'costprice', 'pricepaid', 'purchaseprice',
  ],
  totalCost: ['costbasistotal', 'costbasis', 'totalcost', 'totalcostbasis', 'costbasiscostbasis'],
};

const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

function findColumns(row: string[]) {
  const names = row.map(plain);
  // Names are in order of preference, so the most exact one wins
  const find = (options: string[]) => {
    const match = options.find((o) => names.includes(o));
    return match ? names.indexOf(match) : -1;
  };
  return {
    ticker: find(COLUMNS.ticker),
    shares: find(COLUMNS.shares),
    avgCost: find(COLUMNS.avgCost),
    totalCost: find(COLUMNS.totalCost),
  };
}

/** "$1,234.50" is 1234.5 and "(12)" is -12. Null for blanks, dashes and "n/a". */
function toNumber(raw: string | undefined): number | null {
  const s = (raw ?? '').replace(/[$,\s]/g, '');
  const match = s.match(/^(\()?([+-]?\d*\.?\d+)\)?$/);
  if (!match) return null;
  return match[1] ? -Number(match[2]) : Number(match[2]);
}

/** Makes one position per ticker, for a stock held in two accounts */
export function combineByTicker(positions: ImportedPosition[]): ImportedPosition[] {
  const lots = new Map<string, ImportedPosition[]>();
  for (const p of positions) lots.set(p.ticker, [...(lots.get(p.ticker) ?? []), p]);
  return [...lots].map(([ticker, same]) => ({ ticker, ...combineLots(same) }));
}

/** Reads positions from a broker's file. Throws an Error with a message to show if it can't be used. */
export function readPositions(text: string): CsvResult {
  const rows = parseCsv(text);

  // Many brokers put an account name or date above the column names
  const headerAt = rows.slice(0, 30).findIndex((row) => {
    const c = findColumns(row);
    return c.ticker >= 0 && c.shares >= 0;
  });
  if (headerAt < 0) {
    throw new Error("This file doesn't have columns for the ticker and number of shares. Choose your broker's positions file, saved as CSV.");
  }
  // Buys and sells can't be read as positions without counting sold shares
  if (rows[headerAt].map(plain).some((n) => ['action', 'transcode', 'transactiontype', 'activitytype'].includes(n))) {
    throw new Error("This looks like a list of past trades. Choose the file of your current positions or holdings instead.");
  }
  const col = findColumns(rows[headerAt]);
  if (col.avgCost < 0 && col.totalCost < 0) {
    throw new Error("This file doesn't say what you paid. It needs a column such as Average cost or Cost basis.");
  }

  const found: ImportedPosition[] = [];
  const skipped: SkippedRow[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const name = (row[col.ticker] ?? '').replace(/\*+$/, '').trim();
    // Blank lines, totals and the notes that brokers add at the end
    if (!name || row.length <= Math.max(col.ticker, col.shares) || /total/i.test(name) || plain(name) === 'symbol') continue;

    const skip = (reason: string) => skipped.push({ name: name.slice(0, 40), reason });
    if (/^cash|pending activity/i.test(name)) {
      skip('Cash');
      continue;
    }
    if (/\d/.test(name) && /[CP]/i.test(name) && name.length > 8) {
      skip('An option, not a stock');
      continue;
    }
    const ticker = name.toUpperCase().replace(/[-/ ]/, '.');
    if (!/^[A-Z]{1,5}(\.[A-Z]{1,3})?$/.test(ticker)) {
      skip('Not a US stock ticker');
      continue;
    }
    const shares = toNumber(row[col.shares]);
    if (shares == null || shares <= 0) {
      skip(shares != null && shares < 0 ? 'Shares sold short' : 'No number of shares');
      continue;
    }
    const each = toNumber(row[col.avgCost]);
    const total = toNumber(row[col.totalCost]);
    const avgCost = each ?? (total != null ? total / shares : null);
    if (avgCost == null || avgCost < 0) {
      skip('No purchase cost in the file');
      continue;
    }
    found.push({ ticker, shares, avgCost });
  }

  const positions = combineByTicker(found);
  if (positions.length === 0) throw new Error('No stock positions were found in this file.');
  return { positions, skipped };
}
