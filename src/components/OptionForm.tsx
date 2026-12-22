import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import TickerInput, { keepFocusOnButtons } from './TickerInput';
import { ApiError, checkContract, checkTicker } from '../services/api';
import { closeOption, saveOption } from '../services/optionPositions';
import {
  closedGain, contractSymbol, formatDate, marketToday, OptionPosition, OptionSide, OptionType, SHARES_PER_CONTRACT,
} from '../lib/options';
import { dollars, number, plural, signedDollars } from '../lib/format';

/** What the form starts with, for example a contract picked from the chain. */
export interface OptionFormStart {
  ticker?: string;
  type?: OptionType;
  side?: OptionSide;
  strike?: number;
  expiry?: string;
  premium?: number | null;
}

const field = 'w-full border rounded-lg px-4 py-2.5';

const Dialog: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  const id = useId();
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div onMouseDown={keepFocusOnButtons} className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="bg-black border border-white/15 rounded-xl p-5 md:p-6 max-w-md w-full max-h-full overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 id={id} className="text-xl">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="-mr-2 w-11 h-11 flex items-center justify-center hover:bg-white/10">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

const Buttons: React.FC<{ onCancel: () => void; onSave: () => void; disabled: boolean; label: string }> = ({ onCancel, onSave, disabled, label }) => (
  <div className="flex gap-3 pt-2">
    <button onClick={onCancel} className="flex-1 border border-white/15 hover:bg-white/5 py-2.5">Cancel</button>
    <button onClick={onSave} disabled={disabled} className="flex-1 bg-emerald-700 text-onaccent hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed py-2.5">
      {label}
    </button>
  </div>
);

const Choice: React.FC<{ label: string; value: string; options: [string, string][]; onChange: (value: string) => void }> = ({ label, value, options, onChange }) => (
  <div role="group" aria-label={label} className="flex border border-white/30">
    {options.map(([key, text]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`flex-1 py-2.5 ${value === key ? 'bg-emerald-700 text-onaccent' : 'hover:bg-white/5'}`}>
        {text}
      </button>
    ))}
  </div>
);

interface OptionFormProps {
  start?: OptionFormStart;
  /** The option being changed; without it, a new one is added */
  editing?: OptionPosition;
  onClose: () => void;
  onSaved: () => void;
}

export const OptionForm: React.FC<OptionFormProps> = ({ start, editing, onClose, onSaved }) => {
  const id = useId();
  const from = editing ?? start ?? {};
  const today = marketToday();
  const [ticker, setTicker] = useState(from.ticker ?? '');
  const [type, setType] = useState<OptionType>(from.type ?? 'put');
  const [side, setSide] = useState<OptionSide>(from.side ?? 'sold');
  const [strike, setStrike] = useState(from.strike?.toString() ?? '');
  const [expiry, setExpiry] = useState(from.expiry ?? '');
  const [premium, setPremium] = useState(from.premium?.toString() ?? '');
  const [contracts, setContracts] = useState(editing?.contracts.toString() ?? '1');
  const [openedOn, setOpenedOn] = useState(editing?.openedOn ?? today);
  const [tickerError, setTickerError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const count = Number(contracts);
  const amount = Number(premium) * count * SHARES_PER_CONTRACT;
  const amountsValid = premium.trim() !== '' && Number(premium) >= 0 && Number.isInteger(count) && count > 0;
  const datesValid = !!expiry && !!openedOn && openedOn <= expiry && openedOn <= today;
  const valid = !!ticker.trim() && Number(strike) > 0 && amountsValid && datesValid;

  const save = async () => {
    if (saving || !valid) return;
    setSaving(true);
    setTickerError(null);
    setError(null);
    try {
      let symbol: string;
      try {
        symbol = (await checkTicker(ticker)).symbol;
      } catch (problem) {
        setTickerError((problem as ApiError).message);
        return;
      }
      const draft = {
        ticker: symbol, type, side, strike: Number(strike), expiry, contracts: count, premium: Number(premium), openedOn,
      };
      // Only real contracts are saved. Expired ones can no longer be looked up.
      const changed = !editing || contractSymbol(draft) !== contractSymbol(editing);
      if (changed && expiry >= today) await checkContract(contractSymbol(draft));
      if (!(await saveOption(draft, editing?.id))) {
        setError("Your option couldn't be saved. Please try again.");
        return;
      }
      onSaved();
      onClose();
    } catch (problem) {
      setError((problem as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title={editing ? `Edit ${editing.ticker} option` : 'Add an option'} onClose={onClose}>
      <div className="space-y-4">
        <TickerInput
          value={ticker}
          onChange={(value) => {
            setTicker(value);
            setTickerError(null);
          }}
          error={tickerError}
          onEnter={save}
          autoFocus={!from.ticker}
        />
        <div className="grid min-[360px]:grid-cols-2 gap-3">
          <Choice label="Bought or sold" value={side} options={[['sold', 'Sold'], ['bought', 'Bought']]} onChange={(v) => setSide(v as OptionSide)} />
          <Choice label="Put or call" value={type} options={[['put', 'Put'], ['call', 'Call']]} onChange={(v) => setType(v as OptionType)} />
        </div>
        <div className="grid min-[360px]:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-strike`} className="block text-sm font-medium mb-2">Strike price ($)</label>
            <input id={`${id}-strike`} type="number" min="0" step="0.5" value={strike} onChange={(e) => setStrike(e.target.value)} placeholder="150" className={field} />
          </div>
          <div>
            <label htmlFor={`${id}-contracts`} className="block text-sm font-medium mb-2">Contracts</label>
            <input id={`${id}-contracts`} type="number" min="1" step="1" value={contracts} onChange={(e) => setContracts(e.target.value)} className={field} />
          </div>
        </div>
        <div className="grid min-[430px]:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-expiry`} className="block text-sm font-medium mb-2">Expiration date</label>
            <input id={`${id}-expiry`} type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={`${field} !px-3`} />
          </div>
          <div>
            <label htmlFor={`${id}-opened`} className="block text-sm font-medium mb-2">Date {side}</label>
            <input id={`${id}-opened`} type="date" max={today} value={openedOn} onChange={(e) => setOpenedOn(e.target.value)} className={`${field} !px-3`} />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-premium`} className="block text-sm font-medium mb-2">Premium per share ($)</label>
          <input id={`${id}-premium`} type="number" min="0" step="0.01" value={premium} onChange={(e) => setPremium(e.target.value)} placeholder="2.35" className={field} />
          <p className="text-sm text-white/75 mt-2">
            {amountsValid
              ? `You ${side === 'sold' ? 'received' : 'paid'} ${dollars(amount)} for ${plural(count, 'contract')} (${(count * SHARES_PER_CONTRACT).toLocaleString('en-US')} shares).`
              : 'As your broker quotes it. One contract covers 100 shares.'}
          </p>
        </div>
        {expiry && openedOn > expiry && <p className="text-sm text-red-400">The date {side} is after the expiration date.</p>}
        {openedOn > today && <p className="text-sm text-red-400">The date {side} is in the future.</p>}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <Buttons onCancel={onClose} onSave={save} disabled={saving || !valid} label={saving ? 'Saving…' : editing ? 'Save changes' : 'Add option'} />
      </div>
    </Dialog>
  );
};

interface CloseOptionFormProps {
  option: OptionPosition;
  onClose: () => void;
  onSaved: () => void;
}

/** Records how an option ended, which moves its gain or loss to realized. */
export const CloseOptionForm: React.FC<CloseOptionFormProps> = ({ option, onClose, onSaved }) => {
  const id = useId();
  const today = marketToday();
  const lastDay = option.expiry < today ? option.expiry : today;
  const [contracts, setContracts] = useState(option.contracts.toString());
  const [price, setPrice] = useState(option.expiry < today ? '0' : '');
  const [closedOn, setClosedOn] = useState(lastDay);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const count = Number(contracts);
  const valid =
    Number.isInteger(count) && count > 0 && count <= option.contracts &&
    price.trim() !== '' && Number(price) >= 0 &&
    !!closedOn && closedOn >= option.openedOn && closedOn <= lastDay;
  const result = valid ? closedGain({ ...option, contracts: count, closePrice: Number(price) }) : null;
  const assigned = option.side === 'sold' ? 'assigned' : 'exercised';

  const save = async () => {
    if (saving || !valid) return;
    setSaving(true);
    setError(null);
    if (await closeOption(option.id, count, Number(price), closedOn)) {
      onSaved();
      onClose();
    } else {
      setError("This couldn't be saved. Please try again.");
      setSaving(false);
    }
  };

  return (
    <Dialog title={`Close ${option.ticker} ${number(option.strike)} ${option.type}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-white/80">
          {option.side === 'sold' ? 'Sold' : 'Bought'} at {dollars(option.premium)} per share, expiring {formatDate(option.expiry)}.
        </p>
        <div>
          <label htmlFor={`${id}-price`} className="block text-sm font-medium mb-2">
            Price per share when you {option.side === 'sold' ? 'bought it back' : 'sold it'} ($)
          </label>
          <input id={`${id}-price`} type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.50" autoFocus className={field} />
          <p className="text-sm text-white/75 mt-2">
            Enter 0 if it expired worthless or was {assigned}. If it was {assigned}, also update your shares on the Portfolio page.
          </p>
        </div>
        <div className="grid min-[430px]:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-contracts`} className="block text-sm font-medium mb-2">Contracts (of {option.contracts})</label>
            <input id={`${id}-contracts`} type="number" min="1" max={option.contracts} step="1" value={contracts} onChange={(e) => setContracts(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor={`${id}-closed`} className="block text-sm font-medium mb-2">Date closed</label>
            <input id={`${id}-closed`} type="date" min={option.openedOn} max={lastDay} value={closedOn} onChange={(e) => setClosedOn(e.target.value)} className={`${field} !px-3`} />
          </div>
        </div>
        {result != null && <p aria-live="polite">Realized gain or loss: <span className="font-semibold">{signedDollars(result)}</span></p>}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <Buttons onCancel={onClose} onSave={save} disabled={saving || !valid} label={saving ? 'Saving…' : 'Close option'} />
      </div>
    </Dialog>
  );
};
