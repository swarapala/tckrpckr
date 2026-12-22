import React from 'react';
import Sparkline from './Sparkline';

interface QuoteRowProps {
  title: string;
  subtitle?: string;
  price: number | null;
  change: number | null;
  /** Percentage: 1.2 means +1.2% */
  changePercent: number | null;
  values: number[];
  /** Extra control at the end of the row, such as a remove button */
  action?: React.ReactNode;
}

/** One stock on a phone: name, small chart, then price and today's change, all on one line. */
const QuoteRow: React.FC<QuoteRowProps> = ({ title, subtitle, price, change, changePercent, values, action }) => {
  const up = (change ?? 0) >= 0;
  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 last:border-b-0">
      <div className="flex-1 min-w-0">
        <div className="font-medium leading-snug">{title}</div>
        {subtitle && <div className="text-sm text-white/70">{subtitle}</div>}
      </div>
      <div className="w-14 shrink-0 max-[359px]:hidden">
        <Sparkline values={values} up={up} height={30} />
      </div>
      <div className="shrink-0 min-w-[5.5rem] text-right">
        {price != null ? (
          <div className="figure text-xl leading-snug">{price.toFixed(2)}</div>
        ) : (
          <div className="text-sm text-white/70">No price</div>
        )}
        {change != null && changePercent != null && (
          <div className={`text-sm whitespace-nowrap ${up ? 'text-green-400' : 'text-red-400'}`}>
            {up ? '+' : ''}
            {changePercent.toFixed(2)}%
          </div>
        )}
      </div>
      {action}
    </div>
  );
};

export default QuoteRow;
