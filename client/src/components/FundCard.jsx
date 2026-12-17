import React from 'react';
import { motion } from 'framer-motion';
import { Tilt3DCard } from './Tilt3DCard.jsx';

export function FundCard({
  fund,
  colSpanClass = 'md:col-span-2',
  compact = false,
  index = 0,
  onViewDetails,
}) {
  const isModerate = (fund.riskometer || '').toLowerCase().includes('moderate');
  const riskBadgeClass = isModerate
    ? 'bg-warning-container text-on-warning-container'
    : 'bg-error-container text-on-error-container';

  const isDebt = (fund.category || '').toLowerCase().includes('debt');
  const catBadgeClass = isDebt
    ? 'bg-primary-container text-on-primary-container'
    : 'bg-secondary-container text-on-secondary-container';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, delay: index * 0.07, ease: [0.22, 1, 0.36, 1] }}
      className={`${colSpanClass} h-full`}
    >
      <Tilt3DCard className="h-full" maxTilt={5}>
        <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col justify-between gap-6 transition-all hover:border-primary/60 hover:shadow-[0_12px_36px_rgba(0,255,135,0.12)]">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold ${catBadgeClass}`}
              >
                {fund.category}
              </span>
              <span
                className={`px-2.5 py-1 rounded-full font-label text-[11px] font-semibold ${riskBadgeClass}`}
              >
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
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant flex items-center gap-1.5">
                    <span>NAV {fund.navDate ? `(${fund.navDate})` : ''}</span>
                    <span
                      title={fund.isStale ? 'Cached / delayed data' : 'Verified fresh'}
                      className={`w-1.5 h-1.5 rounded-full inline-block ${
                        fund.isStale ? 'bg-warning' : 'bg-deep-emerald'
                      }`}
                    />
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xl font-semibold text-on-surface tabular-nums">
                      {fund.nav || 'N/A'}
                    </span>
                    {fund.dailyNavChange && (
                      <span
                        className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                          String(fund.dailyNavChange).startsWith('-')
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-primary-container text-on-primary-container'
                        }`}
                      >
                        {fund.dailyNavChange}
                      </span>
                    )}
                  </div>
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
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onViewDetails(fund.id)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-sm font-semibold transition-colors hover:brightness-110 cursor-pointer"
            >
              View Details
            </motion.button>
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
      </Tilt3DCard>
    </motion.div>
  );
}
