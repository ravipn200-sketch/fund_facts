import React from 'react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard & Funds', icon: 'dashboard' },
  { id: 'factbot', label: 'FactBot Studio', icon: 'smart_toy' },
  { id: 'compare', label: 'Compare Matrix', icon: 'compare_arrows' },
];

export function Navbar({ activePage = 'dashboard', onNavigate }) {
  return (
    <header className="sticky top-0 z-40 bg-crisp-white/90 backdrop-blur-md border-b border-outline-variant">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded-xl cursor-pointer"
          >
            <div className="bg-white/95 px-2.5 py-1 rounded-xl shadow-sm">
              <img
                src="/logo.jpg"
                alt="FundFacts — Mutual Fund Insights, Made Simple"
                className="h-9 w-auto object-contain"
              />
            </div>
          </button>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1.5 ml-4 bg-slate-950/40 p-1 rounded-xl border border-blue-300/20">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-label text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-white/90 bg-white/10 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-on-primary-container border border-primary/20 font-label text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-deep-emerald inline-block" aria-hidden="true" />
            Daily Synced via Groww
          </span>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-warning-container text-on-warning-container border border-warning/30 font-label text-xs font-medium">
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              info
            </span>
            Not investment advice
          </span>
        </div>
      </div>

      {/* Mobile navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden border-t border-outline-variant px-4 py-2 gap-1.5 bg-surface-container-low overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex-1 whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-xs font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

export function Header({ lastUpdated, fundCount = 5 }) {
  const formattedSync = lastUpdated
    ? new Date(lastUpdated).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Syncing...';

  return (
    <section
      aria-labelledby="hero-title"
      className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-outline-variant pb-8"
    >
        <div className="max-w-2xl flex flex-col gap-3">
          <span className="self-start inline-flex items-center px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-xs font-medium">
            Built for Beginners &amp; Students
          </span>
          <h1
            id="hero-title"
            className="font-display text-3xl sm:text-[40px] sm:leading-[48px] font-bold tracking-tight text-on-surface text-balance"
          >
            Mutual fund facts, grounded in verified Groww pages.
          </h1>
          <p className="font-body text-base text-on-surface-variant text-pretty max-w-prose">
            Ask plain-language questions about NAVs, expense ratios, exit loads, and fund managers.
            Every FactBot answer comes strictly from 5 verified HDFC mutual fund pages on
            Groww—never guesswork, never advice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl px-4 py-2.5 flex flex-col">
            <span className="font-label text-[11px] font-semibold text-on-surface-variant">
              Verified Sources
            </span>
            <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
              {fundCount} Groww Pages
            </span>
          </div>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl px-4 py-2.5 flex flex-col">
            <span className="font-label text-[11px] font-semibold text-on-surface-variant">
              Last Sync
            </span>
            <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
              {formattedSync}
            </span>
          </div>
      </div>
    </section>
  );
}
