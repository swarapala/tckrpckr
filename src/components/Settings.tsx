import React from 'react';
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
      className={`text-left px-4 py-3 rounded-lg border-2 transition-colors ${
        selected
          ? 'border-emerald-600 bg-emerald-600/10'
          : 'border-white/15 hover:border-white/30 bg-white/5'
      }`}
    >
      {children}
    </button>
  );
}

const Settings: React.FC = () => {
  const { user } = useAuth();
  const prefs = usePreferences();

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Settings</h1>
        <p className="text-white/75">Adjust how tckrpckr looks on this device.</p>
      </div>

      {/* Display */}
      <section className="bg-black rounded-xl p-6 border border-white/10">
        <h2 className="text-xl font-semibold mb-4">Display</h2>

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

      {/* Account */}
      <section className="bg-black rounded-xl p-6 border border-white/10">
        <h2 className="text-xl font-semibold mb-4">Account</h2>
        <div className="p-4 bg-white/5 rounded-lg">
          <div className="font-medium mb-1">Email</div>
          <div className="text-white/75">{user?.email}</div>
        </div>
      </section>

      {/* Data sources */}
      <section className="bg-black rounded-xl p-6 border border-white/10">
        <h2 className="text-xl font-semibold mb-4">Where the data comes from</h2>
        <ul className="space-y-3">
          <li className="p-4 bg-white/5 rounded-lg">
            <div className="font-medium">Prices and charts: Alpaca</div>
            <div className="text-white/75">US stock prices. Charts can lag the market by about 15 minutes.</div>
          </li>
          <li className="p-4 bg-white/5 rounded-lg">
            <div className="font-medium">News: Finnhub</div>
            <div className="text-white/75">Headlines from major financial news outlets.</div>
          </li>
          <li className="p-4 bg-white/5 rounded-lg">
            <div className="font-medium">AI assistant: Claude by Anthropic</div>
            <div className="text-white/75">
              Searches the web and explains what it finds. It can make mistakes, so check important facts.
            </div>
          </li>
        </ul>
        <p className="text-white/75 mt-4">
          tckrpckr is for education and research. It is not financial advice.
        </p>
      </section>

      {/* About */}
      <section className="bg-black rounded-xl p-6 border border-white/10">
        <h2 className="text-xl font-semibold mb-4">About tckrpckr</h2>
        <div className="space-y-3">
          <div className="flex justify-between p-3 bg-white/5 rounded-lg">
            <span className="text-white/75">Version</span>
            <span className="font-medium">{APP_VERSION} Beta</span>
          </div>
          <div className="flex justify-between p-3 bg-white/5 rounded-lg">
            <span className="text-white/75">Developer</span>
            <span className="font-medium">Swara Palanivel</span>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Settings;
