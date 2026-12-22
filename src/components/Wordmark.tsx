import React from 'react';

/** The strikewiz name, set in the display serif. A collapsed sidebar shows only its first letter. */
const Wordmark: React.FC<{ size?: 'sm' | 'lg'; collapsed?: boolean }> = ({ size = 'sm', collapsed = false }) => (
  <span className={`wordmark ${size === 'lg' ? 'text-5xl' : 'text-[1.75rem]'}`}>
    <span className={collapsed ? 'lg:hidden' : ''}>strikewiz</span>
    {collapsed && <span aria-hidden="true" className="hidden lg:inline">s</span>}
  </span>
);

export default Wordmark;
