import React from 'react';

export function FundCard({ fund, colSpanClass = 'md:col-span-2', compact = false, onViewDetails }) {
  const isModerate = (fund.riskometer || '').toLowerCase().includes('moderate');
  const riskBadgeClass = isModerate
    ? 'bg-warning-container text-on-warning-container'
    : 'bg-error-container text-on-error-container';

  const isDebt = (fund.category || '').toLowerCase().includes('debt');
  const catBadgeClass = isDebt
    ? 'bg-primary-container text-on-primary-container'
    : 'bg-secondary-container text-on-secondary-container';

  return (
    <article
      className={`${colSpanClass} h-full bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col justify-between gap-6 transition-all hover:border-primary/50 hover:shadow-[0_0_24px_rgba(16,185,129,0.08)]`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold ${catBadgeClass}`}>
            {fund.category}
          </span>
          <span className={`px-2.5 py-1 rounded-full font-label text-[11px] font-semibold ${riskBadgeClass}`}>
            {fund.riskometer ? `${fund.riskometer} Risk` : 'Risk N/A'}
          </span>
        </div>

        <h3
          className={`font-headline text-on-surface ${
            compact ? 'text-base font-semibold leading-snug' : 'text-xl font-semibold leading-snug'
          }`}
        >
          {fund.name}
        </h3>

        {compact ? (
          <div className="flex flex-col gap-2 pt-3 border-t border-outline-variant">
            <div className="flex items-center justify-between">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                NAV {fund.navDate ? `(${fund.navDate})` : ''}
              </span>
              <span className="font-mono text-xl font-semibold text-on-surface tabular-nums">
                {fund.nav || 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                Expense Ratio
              </span>
              <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                {fund.expenseRatio || 'N/A'}
              </span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-outline-variant">
            <div className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                NAV {fund.navDate ? `(${fund.navDate})` : ''}
              </span>
              <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
                {fund.nav || 'N/A'}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                Expense Ratio
              </span>
              <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
                {fund.expenseRatio || 'N/A'}
              </span>
            </div>
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between gap-2 pt-4 border-t border-outline-variant">
        <button
          type="button"
          onClick={() => onViewDetails(fund.id)}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-sm font-semibold transition-colors hover:bg-on-primary-container cursor-pointer"
        >
          View Details
        </button>
        <a
          href={fund.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${fund.name} on Groww`}
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors"
        >
          <span className="material-symbols-outlined text-base">open_in_new</span>
        </a>
      </footer>
    </article>
  );
}
