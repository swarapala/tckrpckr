import React from 'react';

/** The shield with a gold chevron. The same shapes are in public/favicon.svg. */
const Shield: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="4 3 24 27" aria-hidden="true" className={`shrink-0 ${className}`}>
    <path
      fill="currentColor"
      d="M4 3H28V15C28 15.37 27.99 15.74 27.96 16.09L16 7.125L4.04 16.09C4.01 15.74 4 15.37 4 15ZM16 15.875L25.44 22.95C23.22 26.01 19.78 28.26 16 30C12.22 28.26 8.78 26.01 6.56 22.95Z"
    />
    <path
      fill="rgb(var(--c-rule))"
      d="M16 9.5L27.63 18.22C27.37 19.34 26.97 20.37 26.45 21.34L16 13.5L5.55 21.34C5.03 20.37 4.63 19.34 4.37 18.22Z"
    />
  </svg>
);

/** The strikewiz logo: the shield and the name in the display serif. A collapsed sidebar shows only the shield. */
const Wordmark: React.FC<{ size?: 'sm' | 'lg'; collapsed?: boolean }> = ({ size = 'sm', collapsed = false }) => (
  <span className={`wordmark inline-flex items-center ${size === 'lg' ? 'text-4xl sm:text-5xl gap-3 sm:gap-4' : 'text-[1.75rem] gap-3'}`}>
    <Shield className={size === 'lg' ? 'h-9 sm:h-12' : 'h-7'} />
    <span className={collapsed ? 'lg:sr-only' : ''}>strikewiz</span>
  </span>
);

export default Wordmark;
