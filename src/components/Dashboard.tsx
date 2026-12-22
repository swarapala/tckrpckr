import React, { useState, useEffect, useRef } from 'react';
import Settings from './Settings';
import { Menu, X, TrendingUp, BarChart3, Briefcase, Newspaper, MessageSquare, Settings as SettingsIcon, Search, Filter, Star, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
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
  const [searchOpen, setSearchOpen] = useState(false); // search row under the phone header
  const contentRef = useRef<HTMLDivElement>(null);
  const sidebar = useSidebarWidth();
  // On large screens a collapsed sidebar shows icons only; on phones it always opens full width
  const hideWhenCollapsed = sidebar.collapsed ? 'lg:hidden' : '';
  const { signOut, user } = useAuth();
  const theme = useResolvedTheme();

  // Apply the chosen theme while signed in (sign-in pages always use the default look)
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  // Every page opens at its top
  useEffect(() => {
    contentRef.current?.scrollTo(0, 0);
  }, [currentView, selectedTicker]);

  const lookUpTicker = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const value = e.currentTarget.value.toUpperCase().trim();
    if (!value) return;
    if (value.length > 5) {
      alert('Ticker symbols are usually 1 to 5 letters, for example AAPL or MSFT.');
      return;
    }
    setSelectedTicker(value);
    setCurrentView('analysis');
    setSearchOpen(false);
    e.currentTarget.value = ''; // Clear search box
  };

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
          document.getElementById('ticker-search')?.focus();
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

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm text-white/75">
      <div className="flex items-center gap-4">
        <span>© 2026 strikewiz</span>
        <span className="text-white/70">·</span>
        <span>v{APP_VERSION} beta</span>
        <span className="text-white/70 hidden lg:inline">·</span>
        <span className="text-white/70 hidden lg:inline">Press / to search, 1–7 to switch pages</span>
      </div>
      <div className="flex items-center gap-4">
        <a href="#" className="py-2 lg:py-0 hover:text-white transition-colors">Terms</a>
        <a href="#" className="py-2 lg:py-0 hover:text-white transition-colors">Privacy</a>
        <a href="https://github.com/swarapala/tckrpckr" target="_blank" rel="noopener noreferrer" className="py-2 lg:py-0 hover:text-white transition-colors">GitHub</a>
      </div>
    </div>
  );

  return (
<div className="flex h-screen h-[100dvh] bg-page">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-scrim/60 z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        style={{ '--sidebar-w': `${sidebar.width}px` } as React.CSSProperties}
        className={`
          fixed lg:relative inset-y-0 left-0 z-40 panel-green
          w-[min(20rem,85vw)] lg:w-[var(--sidebar-w)] shrink-0 border-r border-white/10 flex flex-col
          transform ease-in-out duration-300
          ${sidebar.dragging ? 'transition-none' : 'transition-[transform,width,visibility]'}
          ${sidebarOpen ? 'translate-x-0' : 'invisible lg:visible -translate-x-full lg:translate-x-0'}
        `}
      >
        <div className={`py-5 border-b border-white/10 overflow-hidden ${sidebar.collapsed ? 'px-5 lg:px-0 lg:flex lg:justify-center' : 'px-5'}`}>
          <div className="flex items-center justify-between">
            <h1>
              <Wordmark collapsed={sidebar.collapsed} />
            </h1>
            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Close menu"
              className="lg:hidden -mr-2 w-11 h-11 flex items-center justify-center text-white/80"
            >
              <X size={24} strokeWidth={1.5} />
            </button>
          </div>
          <p className={`text-sm text-white/70 mt-2 ${hideWhenCollapsed}`}>Stock research</p>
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
                className={`w-full flex items-center gap-3 px-3 py-3 lg:py-2.5 mb-0.5 border-l-2 transition-colors ${
                  sidebar.collapsed ? 'lg:justify-center lg:px-0' : ''
                } ${
                  currentView === item.id
                    ? 'nav-current text-white font-medium'
                    : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white'
                }`}
              >
                {/* Icons only stand in for the names when the sidebar is collapsed */}
                <Icon size={20} strokeWidth={1.5} className={`shrink-0 hidden ${sidebar.collapsed ? 'lg:block' : ''}`} />
                <span className={`flex-1 text-left truncate ${hideWhenCollapsed}`}>{item.label}</span>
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
                ? 'nav-current text-white font-medium'
                : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <SettingsIcon size={20} strokeWidth={1.5} className={`shrink-0 hidden ${sidebar.collapsed ? 'lg:block' : ''}`} />
            <span className={`flex-1 text-left truncate ${hideWhenCollapsed}`}>Settings</span>
          </button>

          {/* Account (phones and tablets; large screens show it in the top bar) */}
          <div className="lg:hidden mt-3 pt-4 border-t border-white/10 px-3 flex items-center justify-between gap-3">
            <div className="min-w-0 text-sm">
              <div className="font-medium truncate">{user?.user_metadata?.full_name || 'Signed in'}</div>
              <div className="text-white/70 truncate">{user?.email}</div>
            </div>
            <button onClick={signOut} className="shrink-0 px-3 py-2.5 text-sm border border-white/30 rounded-lg">
              Sign out
            </button>
          </div>

          {/* Collapse / expand (large screens only) */}
          <button
            onClick={sidebar.toggleCollapsed}
            aria-label={sidebar.collapsed ? 'Expand menu' : 'Collapse menu'}
            title={sidebar.collapsed ? 'Expand menu' : undefined}
            className={`hidden lg:flex w-full items-center gap-3 py-2.5 mt-1 border-l-2 border-transparent text-white/70 hover:bg-white/5 hover:text-white transition-colors ${
              sidebar.collapsed ? 'justify-center px-0' : 'px-3'
            }`}
          >
            {sidebar.collapsed ? (
              <PanelLeftOpen size={18} strokeWidth={1.75} className="shrink-0" />
            ) : (
              <PanelLeftClose size={18} strokeWidth={1.5} className="shrink-0 order-last" />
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
        {/* Phone and tablet header */}
        <header className="lg:hidden panel-green shrink-0">
          <div className="h-14 px-2 flex items-center justify-between">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              aria-expanded={sidebarOpen}
              className="w-11 h-11 flex items-center justify-center"
            >
              <Menu size={24} strokeWidth={1.5} />
            </button>
            <Wordmark />
            <button
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label={searchOpen ? 'Close search' : 'Look up a stock'}
              aria-expanded={searchOpen}
              className="w-11 h-11 flex items-center justify-center"
            >
              {searchOpen ? <X size={22} strokeWidth={1.5} /> : <Search size={22} strokeWidth={1.5} />}
            </button>
          </div>
          {searchOpen && (
            <div className="sheet px-4 pb-3">
              <input
                type="text"
                autoFocus
                autoCapitalize="characters"
                autoCorrect="off"
                enterKeyHint="search"
                placeholder="Ticker, like AAPL"
                aria-label="Look up a stock by ticker"
                className="w-full border rounded-lg px-4 py-2.5"
                onKeyDown={lookUpTicker}
              />
            </div>
          )}
        </header>

        {/* Large screen top bar */}
        <header className="hidden lg:flex min-h-16 py-2 gap-4 border-b border-white/10 items-center justify-between px-6 bg-chrome">
          <div className="relative flex items-center gap-4 flex-1 min-w-0 max-w-2xl">
            <Search className="hidden sm:block shrink-0 text-white/70" size={18} strokeWidth={1.75} />
            <input
              id="ticker-search"
              type="text"
              placeholder="Look up a ticker, like AAPL, and press Enter"
              aria-label="Look up a stock by ticker"
              className="flex-1 min-w-0 bg-white/5 border border-white/15 rounded-lg pl-4 pr-10 py-2 text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
              onKeyDown={lookUpTicker}
            />
          </div>
          <MarketStatus />
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
  <div className="text-sm hidden xl:block">
    <div className="font-medium">{user?.user_metadata?.full_name || 'User'}</div>
    <div className="text-sm text-white/75">{user?.email}</div>
  </div>
  <button
    onClick={signOut}
    className="lg:ml-2 px-3 py-1.5 text-sm whitespace-nowrap border border-white/15 hover:bg-white/5 text-white/80 rounded-lg transition-colors"
  >
    Sign out
  </button>
</div>
          </div>
        </header>

        {/* The price strip needs width to be readable, so phones (upright or sideways) leave it out */}
        <div className="hidden md:block [@media(max-height:500px)]:hidden">
          <TickerTape
            onSelect={(symbol) => {
              setSelectedTicker(symbol);
              setCurrentView('analysis');
            }}
          />
        </div>

        {/* Content Area */}
        <div ref={contentRef} className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col ${currentView === 'chat' ? 'md:p-6' : 'px-4 py-6 md:p-6'}`}>
          <div className={currentView === 'chat' ? 'flex-1 min-h-0' : 'grow shrink-0'}>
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
          {/* On phones the footer sits at the end of the page instead of taking up the screen */}
          {currentView !== 'chat' && <footer className="lg:hidden mt-8 pt-4 border-t border-white/10">{footer}</footer>}
        </div>

        <footer className="hidden lg:block border-t border-white/10 bg-chrome px-6 py-3">{footer}</footer>
      </main>
    </div>
  );
};

export default Dashboard;
