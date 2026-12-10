import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchMarketClock } from '../services/api';

const etTime = (d: Date) =>
  d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', second: '2-digit' });

const etShort = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Open/closed indicator (from Alpaca's market clock) and a live New York clock. */
const MarketStatus: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: clock } = useQuery({
    queryKey: ['market-clock'],
    queryFn: fetchMarketClock,
    refetchInterval: 60000,
  });

  return (
    <div className="hidden md:flex items-center gap-4 font-mono text-sm whitespace-nowrap shrink-0">
      {clock && (
        <div
          className="flex items-center gap-2"
          title={clock.isOpen ? `Closes ${etShort(clock.nextClose)} ET` : `Opens ${etShort(clock.nextOpen)} ET`}
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full ${clock.isOpen ? 'bg-green-400 live-dot' : 'bg-white/40'}`}
          />
          <span className={clock.isOpen ? 'text-green-400' : 'text-white/70'}>
            {clock.isOpen ? 'MARKET OPEN' : 'MARKET CLOSED'}
          </span>
          <span className="text-white/50 hidden 2xl:inline">
            {clock.isOpen ? `closes ${etShort(clock.nextClose)}` : `opens ${etShort(clock.nextOpen)}`}
          </span>
        </div>
      )}
      <div className="text-white/70 tabular-nums" aria-label="Time in New York">
        {etTime(now)} <span className="text-white/50">ET</span>
      </div>
    </div>
  );
};

export default MarketStatus;
