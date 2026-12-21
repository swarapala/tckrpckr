import React from 'react';

/** The tckrpckr name with its square "t" mark. */
const Wordmark: React.FC<{ size?: 'sm' | 'lg' }> = ({ size = 'sm' }) => {
  const box = size === 'lg' ? 'w-9 h-9 text-xl' : 'w-7 h-7 text-base';
  const text = size === 'lg' ? 'text-3xl' : 'text-xl';
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`${box} rounded-md bg-emerald-700 text-onaccent font-semibold flex items-center justify-center leading-none`}
      >
        t
      </span>
      <span className={`${text} font-semibold tracking-tight text-white`}>tckrpckr</span>
    </span>
  );
};

export default Wordmark;
