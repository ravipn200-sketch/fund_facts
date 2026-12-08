import React, { useEffect, useState } from 'react';
import { fetchFundById } from '../api/client.js';

const MISSING = 'Not available on the fund page.';

export function FundModal({ fundId, onClose }) {
  const [fund, setFund] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!fundId) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetchFundById(fundId)
      .then((res) => {
        if (active) setFund(res.fund);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fundId]);

  useEffect(() => {
    if (!fundId) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fundId, onClose]);

  if (!fundId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-secondary/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-fund-title"
      onClick={onClose}
    >
      <div
        className="bg-surface-container-lowest border border-outline-variant rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {loading && (
          <div className="p-8 text-center font-body text-sm text-on-surface-variant">
            Loading verified fund details...
          </div>
        )}

        {error && (
          <div className="p-8 flex flex-col items-center gap-4">
            <p className="font-body text-sm text-error">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-outline-variant font-label text-sm font-semibold"
            >
              Close
            </button>
          </div>
        )}

        {!loading && !error && fund && (
          <>
            <header className="flex items-start justify-between gap-4 p-6 border-b border-outline-variant">
              <div className="flex flex-col gap-1">
                <span className="self-start px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-[11px] font-semibold">
                  {fund.category}
                </span>
                <h2 id="modal-fund-title" className="font-headline text-xl font-semibold text-on-surface">
                  {fund.name}
                </h2>
                <p className="font-mono text-xs text-on-surface-variant tabular-nums">
                  Retrieved: {new Date(fund.retrievalTimestamp).toLocaleString('en-IN')} · Data as of:{' '}
                  {fund.navDate || 'N/A'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            </header>

            <div className="p-6 flex flex-col gap-6 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-surface-container-low rounded-xl p-3">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    AUM
                  </span>
                  <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                    {fund.aum || MISSING}
                  </span>
                </div>
                <div className="bg-surface-container-low rounded-xl p-3">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    Expense Ratio
                  </span>
                  <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                    {fund.expenseRatio || MISSING}
                  </span>
                </div>
                <div className="bg-surface-container-low rounded-xl p-3">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    Min SIP / Lumpsum
                  </span>
                  <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                    {fund.minimumInvestment?.sip || 'N/A'} / {fund.minimumInvestment?.lumpsum || 'N/A'}
                  </span>
                </div>
                <div className="bg-surface-container-low rounded-xl p-3">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    Riskometer
                  </span>
                  <span className="font-label text-sm font-semibold text-on-surface">
                    {fund.riskometer || MISSING}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {['1Y', '3Y', '5Y'].map((period) => (
                  <div key={period} className="border border-outline-variant rounded-xl p-3">
                    <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                      {period} Return
                    </span>
                    <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                      {fund.historicalReturns?.[period] || MISSING}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    Fund Manager
                  </span>
                  <span className="font-body text-sm text-on-surface">
                    {fund.fundManager || MISSING}
                  </span>
                </div>
                <div>
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    Benchmark Index
                  </span>
                  <span className="font-body text-sm text-on-surface">
                    {fund.benchmarkIndex || MISSING}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                    Exit Load
                  </span>
                  <span className="font-body text-sm text-on-surface">
                    {fund.exitLoad || MISSING}
                  </span>
                </div>
              </div>

              <div>
                <h3 className="font-title text-sm font-semibold text-on-surface mb-1">
                  Investment Objective
                </h3>
                <p className="font-body text-sm text-on-surface-variant">
                  {fund.investmentObjective || MISSING}
                </p>
              </div>

              <div>
                <h3 className="font-title text-sm font-semibold text-on-surface mb-1">
                  Tax Information
                </h3>
                <p className="font-body text-sm text-on-surface-variant">
                  {fund.taxInformation || MISSING}
                </p>
              </div>

              <div>
                <h3 className="font-title text-sm font-semibold text-on-surface mb-2">
                  Major Portfolio Holdings
                </h3>
                {Array.isArray(fund.majorHoldings) && fund.majorHoldings.length > 0 ? (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {fund.majorHoldings.map((h) => (
                      <li
                        key={h.company}
                        className="bg-surface-container-low px-3 py-2 rounded-lg font-mono text-xs text-on-surface flex justify-between gap-2"
                      >
                        <span className="truncate">{h.company}</span>
                        <span className="shrink-0 font-semibold">
                          {h.allocationPercent !== null ? `${h.allocationPercent}%` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="font-body text-sm text-on-surface-variant italic">{MISSING}</p>
                )}
              </div>
            </div>

            <footer className="flex items-center justify-between gap-4 p-5 border-t border-outline-variant bg-surface-container-low">
              <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-xs font-semibold">
                Not investment advice.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-label text-sm font-semibold text-on-surface cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={fund.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-sm font-semibold"
                >
                  Verify on Groww
                </a>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
