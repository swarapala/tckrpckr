import React from 'react';

/** Stands in for a page whose saved data couldn't be loaded. */
const LoadFailed: React.FC<{ title: string; message: string; onRetry: () => void }> = ({ title, message, onRetry }) => (
  <div className="space-y-6">
    <h2 className="text-[1.9rem] leading-tight">{title}</h2>
    <div role="alert" className="bg-black rounded-xl px-6 py-10 border border-white/10 text-center">
      <p className="mb-5">{message}</p>
      <button
        onClick={onRetry}
        className="bg-emerald-700 hover:bg-emerald-800 text-onaccent px-5 py-2.5 rounded-lg transition-colors"
      >
        Try again
      </button>
    </div>
  </div>
);

export default LoadFailed;
