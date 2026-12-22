import React, { useState } from 'react';
import TickerInput from './TickerInput';
import { searchSymbols } from '../services/api';

interface StockSearchProps {
  id?: string;
  autoFocus?: boolean;
  onSelect: (symbol: string) => void;
}

/** Search box at the top of the app. Takes a ticker or a company name and opens that stock. */
const StockSearch: React.FC<StockSearchProps> = ({ id, autoFocus, onSelect }) => {
  const [value, setValue] = useState('');

  const open = (symbol: string) => {
    setValue('');
    // Leave the field, so keys like / and 1-7 work as shortcuts again
    (document.activeElement as HTMLElement | null)?.blur();
    onSelect(symbol);
  };

  // Enter with nothing highlighted opens the best match, so "apple" works as well as "AAPL"
  const openBestMatch = async () => {
    const typed = value.trim();
    if (!typed) return;
    try {
      const [best] = await searchSymbols(typed);
      open(best?.symbol ?? typed);
    } catch {
      open(typed); // The stock page explains it if this isn't a ticker
    }
  };

  return (
    <TickerInput
      inputId={id}
      value={value}
      onChange={setValue}
      onPick={open}
      onEnter={openBestMatch}
      autoFocus={autoFocus}
      floating
      label="Look up a stock by ticker or company name"
      placeholder="Look up a stock, like AAPL or Apple"
    />
  );
};

export default StockSearch;
