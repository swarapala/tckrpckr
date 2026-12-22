import React, { useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import WeeklyEmail from './WeeklyEmail';
import { useAuth } from '../contexts/AuthContext';
import {
  usePreferences,
  setPreferences,
  TEXT_SIZES,
  TextSize,
  ThemeChoice,
} from '../lib/preferences';
import { APP_VERSION } from '../lib/version';

const THEMES: { value: ThemeChoice; label: string; hint: string }[] = [
  { value: 'system', label: 'Match my device', hint: 'Follows your computer or phone setting' },
  { value: 'light', label: 'Light', hint: 'Dark text on a light background' },
  { value: 'dark', label: 'Dark', hint: 'Light text on a dark background' },
];

function OptionButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`text-left px-4 py-3 rounded-lg border transition-colors ${
        selected
          ? 'border-emerald-600 bg-white/5'
          : 'border-white/15 hover:border-white/30'
      }`}
    >
      {children}
    </button>
  );
}

const Settings: React.FC = () => {
  const { user, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const prefs = usePreferences();

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-[1.9rem] leading-tight">Settings</h1>
        <p className="text-white/75 mt-1">Adjust how strikewiz looks on this device.</p>
      </div>

      {/* Display */}
      <section className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
        <h2 className="section-label mb-5">Display</h2>

        <h3 className="font-medium mb-1">Text size</h3>
        <p className="text-white/75 mb-3">Makes all text and buttons larger or smaller.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {(Object.keys(TEXT_SIZES) as TextSize[]).map((size) => (
            <OptionButton
              key={size}
              selected={prefs.textSize === size}
              onClick={() => setPreferences({ textSize: size })}
            >
              <span className="font-semibold" style={{ fontSize: `${TEXT_SIZES[size].px}px` }}>
                {TEXT_SIZES[size].label}
              </span>
              <span className="block text-white/75" style={{ fontSize: `${TEXT_SIZES[size].px - 2}px` }}>
                Sample text Aa
              </span>
            </OptionButton>
          ))}
        </div>

        <h3 className="font-medium mb-1">Color theme</h3>
        <p className="text-white/75 mb-3">Light is often easier to read in a bright room.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {THEMES.map((t) => (
            <OptionButton
              key={t.value}
              selected={prefs.theme === t.value}
              onClick={() => setPreferences({ theme: t.value })}
            >
              <span className="font-semibold block">{t.label}</span>
              <span className="text-white/75">{t.hint}</span>
            </OptionButton>
          ))}
        </div>
      </section>

      <WeeklyEmail />

      {/* Account */}
      <section className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
        <h2 className="section-label mb-3">Account</h2>
        <div className="flex flex-wrap justify-between gap-x-4 py-2">
          <span className="text-white/75">Email</span>
          <span className="break-all">{user?.email}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4 mt-2 border-t border-white/10">
          <span className="text-white/75">Delete your account, positions, options and watchlist</span>
          <button
            onClick={() => {
              setTyped('');
              setDeleting(true);
            }}
            className="px-4 py-2.5 border border-red-400 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
          >
            Delete account
          </button>
        </div>
      </section>

      {deleting && (
        <ConfirmDialog
          title="Delete your account?"
          confirmLabel="Delete account"
          busyLabel="Deleting…"
          confirmDisabled={typed.trim().toUpperCase() !== 'DELETE'}
          onClose={() => setDeleting(false)}
          onConfirm={async () =>
            (await deleteAccount()) ? null : "Your account couldn't be deleted. Nothing was changed. Please try again later."
          }
        >
          <p>Your account, positions, options and watchlist will be removed for good. This can't be undone.</p>
          <label className="block">
            <span className="block text-sm font-medium mb-2">Type DELETE to confirm</span>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              className="w-full border rounded-lg px-4 py-2.5"
            />
          </label>
        </ConfirmDialog>
      )}

      {/* Data sources */}
      <section className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
        <h2 className="section-label mb-3">Where the data comes from</h2>
        <ul className="divide-y divide-white/10">
          <li className="py-3">
            <div className="font-medium">Prices and charts: Alpaca</div>
            <div className="text-white/75">US stock prices. Charts can lag the market by about 15 minutes.</div>
          </li>
          <li className="py-3">
            <div className="font-medium">News and company figures: Finnhub</div>
            <div className="text-white/75">Headlines, P/E, dividends and expected earnings dates.</div>
          </li>
          <li className="py-3">
            <div className="font-medium">Research assistant and stock summaries: Claude by Anthropic</div>
            <div className="text-white/75">
              Searches the web and explains what it finds. It can make mistakes, so check important facts.
            </div>
          </li>
        </ul>
        <p className="text-white/75 mt-4">
          strikewiz is for education and research. It is not financial advice.
        </p>
      </section>

      {/* About */}
      <section className="bg-black rounded-xl p-4 md:p-6 border border-white/10">
        <h2 className="section-label mb-3">About strikewiz</h2>
        <div className="divide-y divide-white/10">
          <div className="flex justify-between py-2.5">
            <span className="text-white/75">Version</span>
            <span>{APP_VERSION} beta</span>
          </div>
          <div className="flex justify-between py-2.5">
            <span className="text-white/75">Developer</span>
            <span className="font-medium">Swara Palanivel</span>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Settings;
