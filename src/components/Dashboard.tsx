import React, { useState, useEffect } from 'react';
import Settings from './Settings';
import { TrendingUp, BarChart3, Briefcase, Newspaper, MessageSquare, Settings as SettingsIcon, Search, Filter, Star, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import MarketOverview from './MarketOverview';
import News from './News';
import ChatBot from './ChatBot';
import Screener from './Screener';
import StockAnalysis from './StockAnalysis';
import Portfolio from './Portfolio';
import { useAuth } from '../contexts/AuthContext';
import Watchlist from './Watchlist';
import { useResolvedTheme } from '../lib/preferences';
import { APP_VERSION } from '../lib/version';
import Wordmark from './Wordmark';
import MarketStatus from './MarketStatus';
import TickerTape from './TickerTape';
import { useSidebarWidth, SIDEBAR_MAX, SIDEBAR_COLLAPSED } from '../lib/sidebarWidth';


type View = 'market' | 'analysis' | 'portfolio' | 'news' | 'chat' | 'screener' | 'watchlist' | 'settings';
const Dashboard: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>('market');
  const [selectedTicker, setSelectedTicker] = useState<string>('AAPL');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const sidebar = useSidebarWidth();
  // On large screens a collapsed sidebar shows icons only; on phones it always opens full width
  const hideWhenCollapsed = sidebar.collapsed ? 'lg:hidden' : '';
  const { signOut, user } = useAuth();
  const theme = useResolvedTheme();

  // Apply the chosen theme while signed in (sign-in pages keep the dark look)
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);
  const navigationItems = [
    { id: 'market' as View, label: 'Market', icon: TrendingUp, key: '1' },
    { id: 'analysis' as View, label: 'Analysis', icon: BarChart3, key: '2' },
    { id: 'portfolio' as View, label: 'Portfolio', icon: Briefcase, key: '3' },
    { id: 'news' as View, label: 'News', icon: Newspaper, key: '4' },
    { id: 'chat' as View, label: 'Research assistant', icon: MessageSquare, key: '5' },
    { id: 'screener' as View, label: 'Screener', icon: Filter, key: '6' },
    { id: 'watchlist' as View, label: 'Watchlist', icon: Star, key: '7' },
  ];

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      switch (e.key) {
        case '/':
          e.preventDefault();
          document.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
          break;
        case '1':
          setCurrentView('market');
          break;
        case '2':
          setCurrentView('analysis');
          break;
        case '3':
          setCurrentView('portfolio');
          break;
        case '4':
          setCurrentView('news');
          break;
        case '5':
          setCurrentView('chat');
          break;
        case '6':
          setCurrentView('screener');
          break;
        case '7':
          setCurrentView('watchlist');
          break;
        case 's':
          setCurrentView('settings');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, []);

  return (
<div className="flex h-screen bg-page">      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 bg-chrome border border-white/15 p-3 rounded-lg shadow-lg"
        aria-label="Open menu"
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-black/50 z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        style={{ '--sidebar-w': `${sidebar.width}px` } as React.CSSProperties}
        className={`
          fixed lg:relative inset-y-0 left-0 z-40 bg-chrome
          w-64 lg:w-[var(--sidebar-w)] shrink-0 border-r border-white/10 flex flex-col
          transform ease-in-out duration-300
          ${sidebar.dragging ? 'transition-none' : 'transition-[transform,width]'}
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className={`py-5 border-b border-white/10 overflow-hidden ${sidebar.collapsed ? 'px-5 lg:px-0 lg:flex lg:justify-center' : 'px-5'}`}>
          <h1 className={sidebar.collapsed ? 'lg:[&>span>span:last-child]:hidden' : ''}>
            <Wordmark />
          </h1>
          <p className={`text-sm text-white/60 mt-2 ${hideWhenCollapsed}`}>Stock research</p>
        </div>

        <nav className="flex-1 px-3 py-4 overflow-y-auto overflow-x-hidden">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setCurrentView(item.id);
                  setSidebarOpen(false); // Close sidebar on mobile when item clicked
                }}
                aria-label={item.label}
                title={sidebar.collapsed ? item.label : undefined}
                aria-current={currentView === item.id ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 mb-0.5 border-l-2 transition-colors ${
                  sidebar.collapsed ? 'lg:justify-center lg:px-0' : ''
                } ${
                  currentView === item.id
                    ? 'border-emerald-600 bg-white/5 text-white'
                    : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon size={18} strokeWidth={1.75} className="shrink-0" />
                <span className={`flex-1 text-left truncate ${hideWhenCollapsed}`}>{item.label}</span>
                <kbd className={`font-mono text-xs text-white/40 border border-white/15 rounded px-1.5 leading-5 ${hideWhenCollapsed}`}>{item.key}</kbd>
              </button>
            );
          })}
        </nav>

        <div className={`border-t border-white/10 ${sidebar.collapsed ? 'p-4 lg:px-3' : 'p-4'}`}>
          <button
            onClick={() => {
              setCurrentView('settings');
              setSidebarOpen(false);
            }}
            aria-label="Settings"
            title={sidebar.collapsed ? 'Settings' : undefined}
            aria-current={currentView === 'settings' ? 'page' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 border-l-2 transition-colors ${
              sidebar.collapsed ? 'lg:justify-center lg:px-0' : ''
            } ${
              currentView === 'settings'
                ? 'border-emerald-600 bg-white/5 text-white'
                : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <SettingsIcon size={18} strokeWidth={1.75} className="shrink-0" />
            <span className={`flex-1 text-left truncate ${hideWhenCollapsed}`}>Settings</span>
            <kbd className={`font-mono text-xs text-white/40 border border-white/15 rounded px-1.5 leading-5 ${hideWhenCollapsed}`}>S</kbd>
          </button>

          {/* Collapse / expand (large screens only) */}
          <button
            onClick={sidebar.toggleCollapsed}
            aria-label={sidebar.collapsed ? 'Expand menu' : 'Collapse menu'}
            title={sidebar.collapsed ? 'Expand menu' : undefined}
            className={`hidden lg:flex w-full items-center gap-3 py-2.5 mt-1 border-l-2 border-transparent text-white/60 hover:bg-white/5 hover:text-white transition-colors ${
              sidebar.collapsed ? 'justify-center px-0' : 'px-3'
            }`}
          >
            {sidebar.collapsed ? (
              <PanelLeftOpen size={18} strokeWidth={1.75} className="shrink-0" />
            ) : (
              <PanelLeftClose size={18} strokeWidth={1.75} className="shrink-0" />
            )}
            <span className={`flex-1 text-left text-sm truncate ${hideWhenCollapsed}`}>Collapse menu</span>
          </button>
        </div>

        {/* Drag handle to resize (large screens only). Double-click resets the width. */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize menu. Use the left and right arrow keys, or Enter to collapse."
          aria-valuemin={SIDEBAR_COLLAPSED}
          aria-valuemax={SIDEBAR_MAX}
          aria-valuenow={sidebar.width}
          tabIndex={0}
          title="Drag to resize. Double-click to reset."
          onDoubleClick={sidebar.resetWidth}
          {...sidebar.handleProps}
          className="group hidden lg:block absolute top-0 -right-1.5 w-3 h-full cursor-col-resize z-10 touch-none focus:outline-none"
        >
          <div
            className={`mx-auto h-full w-0.5 transition-colors ${
              sidebar.dragging ? 'bg-emerald-600' : 'bg-transparent group-hover:bg-emerald-600/70 group-focus-visible:bg-emerald-600'
            }`}
          />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden flex flex-col">
        {/* Top Bar */}
<header className="min-h-16 py-2 gap-4 border-b border-white/10 flex items-center justify-between px-6 bg-chrome">
          <div className="relative flex items-center gap-4 flex-1 min-w-[14rem] max-w-2xl">
            <Search className="text-white/60" size={18} strokeWidth={1.75} />
            <input
              type="text"
              placeholder="Look up a ticker, like AAPL, and press Enter"
              aria-label="Look up a stock by ticker"
              className="flex-1 bg-white/5 border border-white/15 rounded-lg pl-4 pr-10 py-2 text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              onKeyPress={(e) => {
  if (e.key === 'Enter') {
    const value = e.currentTarget.value.toUpperCase().trim();
    if (value) {
      if (value.length > 5) {
        alert('Ticker symbols are usually 1 to 5 letters, for example AAPL or MSFT.');
        return;
      }
      setSelectedTicker(value);
      setCurrentView('analysis');
      e.currentTarget.value = ''; // Clear search box
    }
  }
}}
            />
            <kbd aria-hidden="true" className="hidden sm:block absolute right-3 font-mono text-xs text-white/40 border border-white/15 rounded px-1.5 leading-5 pointer-events-none">/</kbd>
          </div>
          <MarketStatus />
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
  <div aria-hidden="true" className="w-8 h-8 rounded-full bg-white/10 text-white/80 text-sm font-medium flex items-center justify-center">
    {(user?.user_metadata?.full_name || user?.email || 'U').trim().charAt(0).toUpperCase()}
  </div>
  <div className="text-sm hidden xl:block">
    <div className="font-medium">{user?.user_metadata?.full_name || 'User'}</div>
    <div className="text-sm text-white/75">{user?.email}</div>
  </div>
  <button
    onClick={signOut}
    className="ml-2 px-3 py-1.5 text-sm whitespace-nowrap border border-white/15 hover:bg-white/5 text-white/80 rounded-lg transition-colors"
  >
    Sign out
  </button>
</div>
          </div>
        </header>

        <TickerTape
          onSelect={(symbol) => {
            setSelectedTicker(symbol);
            setCurrentView('analysis');
          }}
        />

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-6 grid-backdrop">
          {currentView === 'market' && <MarketOverview />}
          {currentView === 'analysis' && (
            <StockAnalysis 
              ticker={selectedTicker} 
              onTickerChange={setSelectedTicker}
            />
          )}
          {currentView === 'portfolio' && <Portfolio />}
          {currentView === 'news' && <News />}
          {currentView === 'chat' && <ChatBot />}
          {currentView === 'screener' && <Screener />}
          {currentView === 'watchlist' && <Watchlist />}
          {currentView === 'settings' && <Settings />}
        </div>
        
        {/* Footer */}
        <footer className="border-t border-white/10 bg-chrome px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm text-white/75">
            <div className="flex items-center gap-4">
              <span>© 2026 strikewise</span>
              <span className="text-white/60">·</span>
              <span className="font-mono">v{APP_VERSION} beta</span>
              <span className="text-white/60">·</span>
              <span className="text-white/60 text-sm hidden md:inline">Press / to search, 1–7 to switch pages</span>
            </div>
            <div className="flex items-center gap-4">
              <a href="#" className="hover:text-white/90 transition-colors">Terms</a>
              <a href="#" className="hover:text-white/90 transition-colors">Privacy</a>
              <a href="https://github.com/swarapala/tckrpckr" target="_blank" rel="noopener noreferrer" className="hover:text-white/90 transition-colors">GitHub</a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
};

export default Dashboard;
