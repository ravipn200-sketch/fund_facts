import React, { useCallback, useEffect, useState } from 'react';
import { fetchFunds } from './api/client.js';
import { ChatBot } from './components/ChatBot.jsx';
import { ComparePanel } from './components/ComparePanel.jsx';
import { DashboardAnalytics } from './components/DashboardAnalytics.jsx';
import { FactBotAvatar } from './components/FactBotAvatar.jsx';
import { Footer } from './components/Footer.jsx';
import { FundCard } from './components/FundCard.jsx';
import { FundModal } from './components/FundModal.jsx';
import { Navbar } from './components/Header.jsx';

const VALID_PAGES = new Set(['dashboard', 'factbot', 'compare']);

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

  const navigate = useCallback((page) => {
    const target = VALID_PAGES.has(page) ? page : 'dashboard';
    setActivePage(target);
    window.history.replaceState(null, '', `#${target}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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

  return (
    <div id="top" className="relative min-h-screen flex flex-col text-on-surface">
      {/* Fixed Background Video */}
      <video
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover z-0 pointer-events-none"
      >
        <source src="/bg-video.mp4" type="video/mp4" />
      </video>
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/20 z-0 pointer-events-none"
      />

      <div className="relative z-10 min-h-screen flex flex-col">
        <Navbar activePage={activePage} onNavigate={navigate} />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 flex flex-col gap-10">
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

        {activePage === 'dashboard' && (
          <>
            {!loading && funds.length > 0 && (
              <DashboardAnalytics funds={funds} lastUpdated={lastUpdated} />
            )}

            <section id="dashboard" aria-labelledby="dashboard-heading" className="flex flex-col gap-6">
              <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl px-6 py-4 flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2
                    id="dashboard-heading"
                    className="font-headline text-2xl sm:text-3xl font-bold text-on-surface"
                  >
                    Five Verified Mutual Funds
                  </h2>
                  <p className="font-body text-sm text-on-surface-variant">
                    Inspect key metrics or open any fund’s full breakdown sourced directly from
                    Groww.
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-on-surface bg-surface-container-low px-3 py-1.5 rounded-lg border border-outline-variant tabular-nums shrink-0">
                  NAV Date: {navDateLabel}
                </span>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-6 gap-6">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className={`${
                        idx < 2 ? 'md:col-span-3' : 'md:col-span-2'
                      } h-56 bg-surface-container-lowest border border-outline-variant rounded-2xl animate-pulse`}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-6 gap-6 items-stretch">
                  {funds.map((fund, idx) => (
                    <FundCard
                      key={fund.id}
                      fund={fund}
                      colSpanClass={idx < 2 ? 'md:col-span-3' : 'md:col-span-2'}
                      compact={idx >= 2}
                      onViewDetails={setSelectedFundId}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activePage === 'factbot' && (
          <ChatBot
            fundCount={funds.length || 5}
            messages={chatMessages}
            setMessages={setChatMessages}
          />
        )}

        {activePage === 'compare' && (
          <>
            {loading ? (
              <div className="h-72 bg-surface-container-lowest border border-outline-variant rounded-2xl animate-pulse" />
            ) : (
              <ComparePanel funds={funds} />
            )}
          </>
        )}
      </main>

      {activePage !== 'factbot' && (
        <button
          type="button"
          onClick={() => navigate('factbot')}
          className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-3 pl-2 pr-4 py-2 rounded-full bg-surface-container-lowest border border-primary/30 shadow-lg hover:shadow-xl hover:border-primary transition-all cursor-pointer"
          aria-label="Open FactBot Studio"
        >
          <FactBotAvatar size="sm" />
          <span className="font-label text-sm font-semibold text-on-surface">Ask FactBot</span>
        </button>
      )}

      <Footer />
      </div>

      <FundModal fundId={selectedFundId} onClose={() => setSelectedFundId(null)} />
    </div>
  );
}
