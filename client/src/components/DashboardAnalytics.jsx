import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Tilt3DCard } from './Tilt3DCard.jsx';

const DONUT_COLORS = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#06B6D4'];

function shortName(name) {
  return name
    .replace(' Direct Plan Growth', '')
    .replace(' Direct Growth', '')
    .replace(' Fund', '');
}

function parsePercent(str) {
  if (!str) return null;
  const num = parseFloat(String(str).replace('%', ''));
  return Number.isFinite(num) ? num : null;
}

function parseAum(str) {
  if (!str) return 0;
  const cleaned = String(str).replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function DashboardAnalytics({ funds = [], lastUpdated }) {
  const [returnPeriod, setReturnPeriod] = useState('1Y');

  const kpis = useMemo(() => {
    if (funds.length === 0) return null;

    const withExpense = funds
      .map((f) => ({ name: shortName(f.name), val: parsePercent(f.expenseRatio), raw: f.expenseRatio }))
      .filter((x) => x.val !== null)
      .sort((a, b) => a.val - b.val);

    const with1Y = funds
      .map((f) => ({
        name: shortName(f.name),
        val: parsePercent(f.historicalReturns?.['1Y']),
        raw: f.historicalReturns?.['1Y'],
      }))
      .filter((x) => x.val !== null)
      .sort((a, b) => b.val - a.val);

    const totalAum = funds.reduce((sum, f) => sum + parseAum(f.aum), 0);

    const staleCount = funds.filter((f) => f.isStale).length;

    return {
      lowestExpense: withExpense[0] || null,
      highest1Y: with1Y[0] || null,
      totalAum,
      staleCount,
      syncTime: lastUpdated
        ? new Date(lastUpdated).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Syncing...',
      navDate: funds[0]?.navDate || 'N/A',
    };
  }, [funds, lastUpdated]);

  const chartData = useMemo(() => {
    return funds
      .map((f) => {
        const raw = f.historicalReturns?.[returnPeriod] || null;
        const val = parsePercent(raw);
        return { id: f.id, name: shortName(f.name), val, raw };
      })
      .sort((a, b) => (b.val ?? -999) - (a.val ?? -999))
      .slice(0, 8);
  }, [funds, returnPeriod]);

  const maxReturn = Math.max(10, ...chartData.map((d) => Math.abs(d.val || 0)));

  const donutSegments = useMemo(() => {
    const sorted = funds
      .map((f) => ({
        id: f.id,
        name: shortName(f.name),
        aumNum: parseAum(f.aum),
        aumRaw: f.aum || 'N/A',
      }))
      .sort((a, b) => b.aumNum - a.aumNum);

    const topItems = sorted.slice(0, 5);
    const restAum = sorted.slice(5).reduce((s, item) => s + item.aumNum, 0);
    if (restAum > 0) {
      topItems.push({
        id: 'others',
        name: 'Other Funds',
        aumNum: restAum,
        aumRaw: `₹${Math.round(restAum).toLocaleString('en-IN')} Cr`,
      });
    }

    const items = topItems.map((item, idx) => ({
      ...item,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    }));
    const total = items.reduce((s, i) => s + i.aumNum, 0) || 1;
    let cumulative = 0;
    const radius = 52;
    const circumference = 2 * Math.PI * radius;

    return {
      total,
      circumference,
      segments: items.map((item) => {
        const pct = (item.aumNum / total) * 100;
        const dash = (item.aumNum / total) * circumference;
        const offset = -cumulative;
        cumulative += dash;
        return { ...item, pct, dash, offset };
      }),
    };
  }, [funds]);

  if (!kpis) return null;

  return (
    <section aria-label="Dashboard Overview" className="flex flex-col gap-6">
      {/* 4 KPI Summary Cards (3D Tilt + Staggered Entrance) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.05 }}
        >
          <Tilt3DCard maxTilt={5}>
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-primary/50 transition-colors">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-xs text-on-surface-variant">
                  Combined AUM
                </span>
                <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
                  ₹{Math.round(kpis.totalAum).toLocaleString('en-IN')} Cr
                </span>
                <span className="font-label text-xs text-on-primary-container">
                  Source: Groww verified
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-primary-container/60 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined text-xl">account_balance_wallet</span>
              </div>
            </div>
          </Tilt3DCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.1 }}
        >
          <Tilt3DCard maxTilt={5}>
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-primary/50 transition-colors">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-xs text-on-surface-variant">Lowest Expense Ratio</span>
                <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
                  {kpis.lowestExpense ? kpis.lowestExpense.raw : 'N/A'}
                </span>
                <span className="font-label text-xs text-on-primary-container truncate max-w-[180px]">
                  {kpis.lowestExpense ? kpis.lowestExpense.name : '—'}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                <span className="material-symbols-outlined text-xl">percent</span>
              </div>
            </div>
          </Tilt3DCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.15 }}
        >
          <Tilt3DCard maxTilt={5}>
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-primary/50 transition-colors">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-xs text-on-surface-variant">Top 1Y Historical Return</span>
                <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
                  {kpis.highest1Y ? kpis.highest1Y.raw : 'N/A'}
                </span>
                <span className="font-label text-xs text-on-primary-container truncate max-w-[180px]">
                  {kpis.highest1Y ? kpis.highest1Y.name : '—'}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
                <span className="material-symbols-outlined text-xl">trending_up</span>
              </div>
            </div>
          </Tilt3DCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.2 }}
        >
          <Tilt3DCard maxTilt={5}>
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 flex items-start justify-between gap-3 hover:border-primary/50 transition-colors">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-xs text-on-surface-variant">Daily Sync &amp; NAV Date</span>
                <span className="font-mono text-xl font-semibold text-on-surface tabular-nums">
                  {kpis.navDate}
                </span>
                <span className="font-label text-xs text-on-surface-variant flex items-center gap-1.5 flex-wrap">
                  <span>Refreshed: {kpis.syncTime}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      kpis.staleCount === 0
                        ? 'bg-primary-container text-on-primary-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {kpis.staleCount === 0 ? 'Fresh' : `${kpis.staleCount} Stale`}
                  </span>
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-warning-container/60 border border-warning/20 flex items-center justify-center text-warning shrink-0">
                <span className="material-symbols-outlined text-xl">schedule</span>
              </div>
            </div>
          </Tilt3DCard>
        </motion.div>
      </div>

      {/* Analytics Row: Returns Comparison Bar Chart + AUM Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-headline text-base font-semibold text-on-surface">
                Historical Returns Comparison
              </h2>
              <p className="font-body text-xs text-on-surface-variant">
                Top funds by {returnPeriod} returns reported on Groww
              </p>
            </div>
            <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant">
              {['1Y', '3Y', '5Y'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReturnPeriod(p)}
                  className={`px-3 py-1 rounded-lg font-mono text-xs font-medium transition-colors cursor-pointer ${
                    returnPeriod === p
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3.5 my-auto">
            {chartData.map((d) => {
              const widthPct = d.val !== null ? Math.max(4, (Math.abs(d.val) / maxReturn) * 100) : 0;
              return (
                <div key={d.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-label font-medium text-on-surface">{d.name}</span>
                    <span className="font-mono text-on-surface-variant tabular-nums">
                      {d.raw || 'Not available on the fund page.'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-surface-container-low overflow-hidden">
                    {d.val !== null && (
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${widthPct}%` }}
                        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full bg-gradient-to-r from-[#00C853] to-[#00FF87] shadow-[0_0_10px_rgba(0,255,135,0.45)]"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
          <div>
            <h2 className="font-headline text-base font-semibold text-on-surface">
              AUM Distribution
            </h2>
            <p className="font-body text-xs text-on-surface-variant">
              Share of Assets Under Management across loaded funds
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
            <div className="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                {donutSegments.segments.map((seg) => (
                  <circle
                    key={seg.id}
                    cx="70"
                    cy="70"
                    r="52"
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={`${seg.dash} ${donutSegments.circumference}`}
                    strokeDashoffset={seg.offset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xs font-semibold text-on-surface tabular-nums">
                  AUM Share
                </span>
                <span className="font-label text-[10px] text-on-surface-variant">Total AUM</span>
              </div>
            </div>

            <ul className="flex-1 w-full flex flex-col gap-2">
              {donutSegments.segments.map((seg) => (
                <li key={seg.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-label text-on-surface truncate">{seg.name}</span>
                  </div>
                  <span className="font-mono text-on-surface-variant tabular-nums shrink-0">
                    {seg.pct.toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
