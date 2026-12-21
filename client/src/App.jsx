import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { fetchFunds } from './api/client.js';
import { Background3D } from './components/Background3D.jsx';
import { ChatBot } from './components/ChatBot.jsx';
import { ComparePanel } from './components/ComparePanel.jsx';
import { DashboardAnalytics } from './components/DashboardAnalytics.jsx';
import { FactBotAvatar } from './components/FactBotAvatar.jsx';
import { FloatingAgent } from './components/FloatingAgent.jsx';
import { FundCard } from './components/FundCard.jsx';
import { FundModal } from './components/FundModal.jsx';
import { Navbar } from './components/Header.jsx';

const VALID_PAGES = new Set(['dashboard', 'funds', 'factbot', 'compare']);

function getInitialPage() {
  const hash = window.location.hash.replace('#', '');
  return VALID_PAGES.has(hash) ? hash : 'dashboard';
}

export default function App() {
  const [activePage, setActivePage] = useState(getInitialPage);
  const [funds, setFunds] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedFundId, setSelectedFundId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [fundSearch, setFundSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const scrollToContent = useCallback(() => {
    const el = document.getElementById('content-stage');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const navigate = useCallback(
    (page) => {
      const target = VALID_PAGES.has(page) ? page : 'dashboard';
      setActivePage(target);
      window.history.replaceState(null, '', `#${target}`);
      scrollToContent();
    },
    [scrollToContent]
  );

  useEffect(() => {
    const onHashChange = () => setActivePage(getInitialPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFunds();
      setFunds(data.funds || []);
      setLastUpdated(data.lastUpdated || null);
    } catch (err) {
      setError(err.message || 'Unable to load mutual fund data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const navDateLabel = funds[0]?.navDate || 'Latest';
  const categories = ['All', ...Array.from(new Set(funds.map((f) => f.category).filter(Boolean)))];
  const filteredFunds = funds.filter((f) => {
    const matchesCat = selectedCategory === 'All' || f.category === selectedCategory;
    const matchesSearch =
      !fundSearch.trim() || f.name.toLowerCase().includes(fundSearch.trim().toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div id="top" className="relative min-h-screen flex flex-col text-on-surface">
      <Background3D activePage={activePage} />

      <div className="relative z-10 min-h-screen flex flex-col">
        <Navbar activePage={activePage} onNavigate={navigate} />

        {/* Full-screen 3D Background Entrance Stage */}
        <section
          aria-label="Welcome"
          className="min-h-[calc(100dvh-116px)] md:min-h-[calc(100dvh-72px)] flex flex-col items-center justify-center px-4 pointer-events-none"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="text-center max-w-3xl flex flex-col items-center gap-4 px-6 py-7 rounded-3xl bg-slate-950/45 backdrop-blur-md border border-white/15 shadow-2xl"
          >
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary-container border border-primary/30 font-label text-xs font-semibold text-on-primary-container">
              <span className="w-2 h-2 rounded-full bg-deep-emerald animate-pulse" />
              Verified Groww Funds · Daily Synced
            </span>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight text-balance">
              Mutual Fund Intelligence, Grounded in Fact.
            </h1>
            <p className="font-body text-sm sm:text-base text-slate-200 max-w-xl">
              Explore live NAVs, compare expense ratios, and ask FactBot plain-language questions
              sourced strictly from verified Groww pages.
            </p>
          </motion.div>
        </section>

        <main
          id="content-stage"
          className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-10 scroll-mt-20 flex flex-col gap-10"
        >
        {error && (
          <div className="bg-error-container text-on-error-container border border-error/20 rounded-2xl p-5 flex items-center justify-between gap-4 flex-wrap">
            <span className="font-body text-sm">{error}</span>
            <button
              type="button"
              onClick={loadData}
              className="px-4 py-2 rounded-lg bg-error text-on-error font-label text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {activePage === 'dashboard' && (
            <motion.div
              key="page-dashboard"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col gap-10"
            >
              {loading ? (
                <div className="h-72 bg-surface-container-lowest border border-outline-variant rounded-2xl animate-pulse" />
              ) : (
                funds.length > 0 && (
                  <DashboardAnalytics funds={funds} lastUpdated={lastUpdated} />
                )
              )}
            </motion.div>
          )}

          {activePage === 'funds' && (
            <motion.div
              key="page-funds"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col gap-10"
            >
              <section id="funds" aria-labelledby="funds-heading" className="flex flex-col gap-6">
                <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl px-6 py-4 flex flex-col gap-4">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h2
                          id="funds-heading"
                          className="font-headline text-2xl sm:text-3xl font-bold text-on-surface"
                        >
                          Verified Mutual Funds
                        </h2>
                        {!loading && funds.length > 0 && (
                          <span className="font-mono text-xs font-semibold text-on-primary-container bg-primary-container px-2.5 py-0.5 rounded-full tabular-nums">
                            {filteredFunds.length === funds.length
                              ? `${funds.length} funds`
                              : `${filteredFunds.length} of ${funds.length}`}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-sm text-on-surface-variant">
                        Inspect key metrics or open any fund’s full breakdown sourced directly from
                        Groww.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="search"
                        value={fundSearch}
                        onChange={(e) => setFundSearch(e.target.value)}
                        placeholder="Search funds..."
                        className="w-full sm:w-56 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-1.5 font-body text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                      />
                      <span className="font-mono text-xs font-medium text-on-surface bg-surface-container-low px-3 py-1.5 rounded-lg border border-outline-variant tabular-nums shrink-0">
                        NAV Date: {navDateLabel}
                      </span>
                    </div>
                  </div>

                  {categories.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold border transition-colors cursor-pointer ${
                            selectedCategory === cat
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[0, 1, 2, 3, 4, 5].map((idx) => (
                      <div
                        key={idx}
                        className="h-56 bg-surface-container-lowest border border-outline-variant rounded-2xl animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                    {filteredFunds.map((fund, idx) => (
                      <FundCard
                        key={fund.id}
                        fund={fund}
                        index={idx}
                        colSpanClass=""
                        compact
                        onViewDetails={setSelectedFundId}
                      />
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {activePage === 'factbot' && (
            <motion.div
              key="page-factbot"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
            >
              <ChatBot
                fundCount={funds.length || 33}
                messages={chatMessages}
                setMessages={setChatMessages}
                onSelectFund={setSelectedFundId}
              />
            </motion.div>
          )}

          {activePage === 'compare' && (
            <motion.div
              key="page-compare"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
            >
              {loading ? (
                <div className="h-72 bg-surface-container-lowest border border-outline-variant rounded-2xl animate-pulse" />
              ) : (
                <ComparePanel funds={funds} />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {activePage !== 'factbot' && (
        <FloatingAgent
          messages={chatMessages}
          setMessages={setChatMessages}
          onSelectFund={setSelectedFundId}
          onOpenStudio={() => navigate('factbot')}
        />
      )}

      </div>

      <FundModal fundId={selectedFundId} onClose={() => setSelectedFundId(null)} />
    </div>
  );
}
