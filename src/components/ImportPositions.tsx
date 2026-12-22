import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { checkTickers } from '../services/api';
import { addPositions, combineLots, mergePositions, Position } from '../services/portfolio';
import { combineByTicker, readPositions, ImportedPosition, SkippedRow } from '../lib/importCsv';

interface ImportPositionsProps {
  portfolioId: string;
  positions: Position[];
  onClose: () => void;
  /** Something was saved, so the page should load the positions again */
  onSaved: () => Promise<void>;
}

const MAX_POSITIONS = 500;
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const count = (n: number) => `${n} position${n === 1 ? '' : 's'}`;

/** Adds positions from a broker's CSV file. Everything is shown first, and nothing is saved until confirmed. */
const ImportPositions: React.FC<ImportPositionsProps> = ({ portfolioId, positions, onClose, onSaved }) => {
  const [found, setFound] = useState<ImportedPosition[] | null>(null);
  const [skipped, setSkipped] = useState<SkippedRow[]>([]);
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [busy, onClose]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same file be chosen again after it's corrected
    if (!file) return;
    setError(null);
    if (file.size > 1024 * 1024) {
      setError('This file is too large. Choose a positions file, saved as CSV.');
      return;
    }
    setBusy(true);
    try {
      const result = readPositions(await file.text());
      if (result.positions.length > MAX_POSITIONS) throw new Error(`This file has more than ${MAX_POSITIONS} positions.`);
      const known = await checkTickers(result.positions.map((p) => p.ticker));
      const real = combineByTicker(
        result.positions.filter((p) => known[p.ticker]).map((p) => ({ ...p, ticker: known[p.ticker] }))
      );
      const unknown = result.positions.filter((p) => !known[p.ticker]);
      if (real.length === 0) throw new Error('None of the tickers in this file is a US stock or fund we cover.');
      setFound(real);
      setSkipped([...result.skipped, ...unknown.map((p) => ({ name: p.ticker, reason: 'Not a US stock or fund we cover' }))]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const heldLots = (ticker: string) => positions.filter((p) => p.ticker.toUpperCase() === ticker);
  const rows = (found ?? []).map((p) => {
    const lots = heldLots(p.ticker);
    const held = lots.length ? combineLots(lots) : null;
    const same = lots.length === 1 && held!.shares === p.shares && Math.abs(held!.avgCost - p.avgCost) < 0.005;
    return { ...p, lots, held, same };
  });
  const added = rows.filter((r) => !r.held);
  const changed = rows.filter((r) => r.held && !r.same);
  const unchanged = rows.filter((r) => r.same);
  const toSave = added.length + (replace ? changed.length : 0);

  const handleSave = async () => {
    setBusy(true);
    setError(null);
    const failed: string[] = [];
    if (added.length && !(await addPositions(portfolioId, added))) failed.push(...added.map((r) => r.ticker));
    if (replace) {
      for (const { ticker, shares, avgCost, lots } of changed) {
        const [keep, ...rest] = lots;
        if (!(await mergePositions(keep, { ticker, shares, avgCost }, rest))) failed.push(ticker);
      }
    }
    // Load what is really saved, so trying again only repeats what failed
    await onSaved();
    setBusy(false);
    if (failed.length) setError(`These couldn't be saved: ${failed.join(', ')}. Please try again.`);
    else onClose();
  };

  return (
    <div className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import positions"
        className="bg-black border border-white/15 rounded-xl p-5 sm:p-6 max-w-lg w-full max-h-full overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl">Import positions</h3>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="p-2 hover:bg-white/10 rounded-lg transition-colors">
            <X size={20} />
          </button>
        </div>

        {!found ? (
          <div className="space-y-4">
            <ol className="list-decimal ml-5 space-y-2 text-white/85">
              <li>On your broker's website, open your positions or holdings page.</li>
              <li>Choose Export or Download, and pick CSV.</li>
              <li>Choose that file here. You'll see what's in it before anything is saved.</li>
            </ol>
            <p className="text-sm text-white/70">
              The file needs the ticker, number of shares and cost. It's read on your device, and only those three are saved.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {added.length > 0 && (
              <section>
                <h4 className="font-medium mb-1">New: {count(added.length)}</h4>
                <ul className="divide-y divide-white/10 border-y border-white/10">
                  {added.map((r) => (
                    <li key={r.ticker} className="py-2.5 flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{r.ticker}</span>
                      <span className="text-sm text-right">
                        {r.shares} shares at {money(r.avgCost)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {changed.length > 0 && (
              <section>
                <h4 className="font-medium mb-1">Already in your portfolio, with different numbers: {changed.length}</h4>
                <ul className="divide-y divide-white/10 border-y border-white/10">
                  {changed.map((r) => (
                    <li key={r.ticker} className="py-2.5 flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{r.ticker}</span>
                      <span className="text-sm text-right">
                        <span className="block text-white/70">
                          Now {r.held!.shares} shares at {money(r.held!.avgCost)}
                        </span>
                        <span className="block">
                          File {r.shares} shares at {money(r.avgCost)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                <fieldset className="mt-2">
                  <legend className="sr-only">What to do with these</legend>
                  <label className="flex items-center gap-3 py-2.5 cursor-pointer">
                    <input type="radio" name="held" checked={replace} onChange={() => setReplace(true)} className="w-5 h-5 shrink-0" />
                    Replace with the numbers in the file
                  </label>
                  <label className="flex items-center gap-3 py-2.5 cursor-pointer">
                    <input type="radio" name="held" checked={!replace} onChange={() => setReplace(false)} className="w-5 h-5 shrink-0" />
                    Leave them as they are now
                  </label>
                </fieldset>
              </section>
            )}
            {unchanged.length > 0 && (
              <p className="text-sm text-white/75">Already up to date: {unchanged.map((r) => r.ticker).join(', ')}</p>
            )}
            {skipped.length > 0 && (
              <section>
                <h4 className="font-medium mb-1">Not imported: {skipped.length}</h4>
                <ul className="text-sm text-white/75 space-y-1">
                  {skipped.map((s, i) => (
                    <li key={i} className="break-words">
                      {s.name}: {s.reason}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="text-sm text-white/70">Positions that aren't in the file stay in your portfolio.</p>
          </div>
        )}

        {error && (
          <p role="alert" className="text-red-400 mt-4">
            {error}
          </p>
        )}

        <div className="flex gap-3 pt-6">
          <button
            onClick={found ? () => { setFound(null); setError(null); } : onClose}
            disabled={busy}
            className="flex-1 border border-white/15 hover:bg-white/5 py-2.5 rounded-lg transition-colors disabled:opacity-60"
          >
            {found ? 'Back' : 'Cancel'}
          </button>
          {found ? (
            <button
              onClick={toSave ? handleSave : onClose}
              disabled={busy}
              className="flex-1 bg-emerald-700 text-onaccent hover:bg-emerald-800 disabled:opacity-60 py-2.5 rounded-lg transition-colors"
            >
              {busy ? 'Saving…' : toSave ? `Save ${count(toSave)}` : 'Done'}
            </button>
          ) : (
            <label
              className={`flex-1 text-center bg-emerald-700 text-onaccent hover:bg-emerald-800 py-2.5 rounded-lg transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-emerald-600 focus-within:ring-offset-2 ${
                busy ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              {busy ? 'Reading…' : 'Choose file'}
              <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={handleFile} disabled={busy} className="sr-only" />
            </label>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportPositions;
