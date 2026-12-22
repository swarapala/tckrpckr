import React, { useEffect, useId, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { searchSymbols, SymbolMatch } from '../services/api';

interface TickerInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Shown under the field, for example when the ticker doesn't exist */
  error?: string | null;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Enter pressed with no suggestion highlighted */
  onEnter?: () => void;
  /** A suggestion was chosen. Without this, the choice just fills in the field. */
  onPick?: (symbol: string) => void;
  /** Puts the suggestions on top of the page instead of moving what's below, and hides the label from view */
  floating?: boolean;
  label?: string;
  placeholder?: string;
  inputId?: string;
}

/**
 * For the element around a dialog with a TickerInput. Pressing a button would take focus from the field,
 * which closes the suggestions and moves the button away before the click lands. This keeps focus in place.
 */
export const keepFocusOnButtons = (e: React.MouseEvent) => {
  if ((e.target as HTMLElement).closest('button')) e.preventDefault();
};

/** Ticker field that suggests real US stocks and funds while you type a ticker or company name. */
const TickerInput: React.FC<TickerInputProps> = ({
  value,
  onChange,
  error,
  disabled,
  autoFocus,
  onEnter,
  onPick,
  floating,
  label = 'Ticker or company name',
  placeholder = 'AAPL or Apple',
  inputId,
}) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [picked, setPicked] = useState<SymbolMatch | null>(null);
  const [query, setQuery] = useState('');

  // Wait for a short pause in typing before asking the server
  useEffect(() => {
    const timer = setTimeout(() => setQuery(value.trim()), 150);
    return () => clearTimeout(timer);
  }, [value]);

  const { data, isError, isPlaceholderData } = useQuery({
    queryKey: ['symbol-search', query],
    queryFn: () => searchSymbols(query),
    enabled: open && query.length > 0,
    staleTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 1,
  });

  const matches = value.trim() && data ? data : [];
  const showList = open && matches.length > 0;
  const nothingFound =
    open && !!data && !isPlaceholderData && query.length > 0 && query === value.trim() && matches.length === 0;

  const pick = (match: SymbolMatch) => {
    setOpen(false);
    setActive(-1);
    if (onPick) {
      onPick(match.symbol);
      return;
    }
    setPicked(match);
    onChange(match.symbol);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && showList) {
      e.preventDefault();
      setActive((i) => (i + 1) % matches.length);
    } else if (e.key === 'ArrowUp' && showList) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? matches.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (showList && matches[active]) pick(matches[active]);
      else onEnter?.();
    } else if (e.key === 'Escape' && showList) {
      e.stopPropagation(); // close the list, not the dialog around it
      setOpen(false);
    }
  };

  return (
    <div className={floating ? 'relative' : ''}>
      <label htmlFor={inputId ?? `${id}-input`} className={floating ? 'sr-only' : 'block text-sm font-medium mb-2'}>
        {label}
      </label>
      <input
        id={inputId ?? `${id}-input`}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList && active >= 0 ? `${id}-${active}` : undefined}
        aria-invalid={!!error}
        aria-describedby={`${id}-note`}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        onChange={(e) => {
          onChange(e.target.value.toUpperCase());
          setPicked(null);
          setActive(-1);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full border rounded-lg px-4 py-2.5 disabled:opacity-50"
        placeholder={placeholder}
      />
      {showList && (
        <ul id={`${id}-list`} role="listbox" aria-label="Matching stocks" className={`border border-t-0 border-white/30 divide-y divide-white/10 ${
            floating ? 'absolute left-0 right-0 top-full z-30 bg-black shadow-lg' : ''
          }`}
        >
          {matches.map((match, i) => (
            <li
              key={match.symbol}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Keep focus in the field, so the list is still open when the click lands
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(match)}
              className={`flex items-baseline gap-3 px-4 py-2.5 cursor-pointer ${i === active ? 'bg-white/10' : 'hover:bg-white/5'}`}
            >
              <span className="font-semibold w-16 shrink-0">{match.symbol}</span>
              <span className="text-sm text-white/75 truncate">{match.name}</span>
            </li>
          ))}
        </ul>
      )}
      <div
        id={`${id}-note`}
        aria-live="polite"
        className={`text-sm ${
          floating && open && (nothingFound || isError) ? 'absolute left-0 right-0 top-full z-30 bg-black border border-white/30 px-4 pb-2' : ''
        }`}
      >
        {error ? (
          <p className="text-red-400 mt-2">{error}</p>
        ) : nothingFound ? (
          <p className="text-white/75 mt-2">No US stock or fund matches “{value.trim()}”.</p>
        ) : open && isError ? (
          <p className="text-white/75 mt-2">Suggestions aren't available right now. You can still type a ticker.</p>
        ) : picked && picked.symbol === value ? (
          <p className="text-white/75 mt-2">{picked.name}</p>
        ) : null}
      </div>
    </div>
  );
};

export default TickerInput;
