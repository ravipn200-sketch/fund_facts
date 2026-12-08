import React, { useEffect, useState } from 'react';

const MISSING = 'Not available on the fund page.';

function shortLabel(name) {
  return name
    .replace(' Direct Plan Growth', '')
    .replace(' Direct Growth', '')
    .replace(' Fund', '');
}

export function ComparePanel({ funds }) {
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (funds.length > 0 && selectedIds.length === 0) {
      setSelectedIds(funds.slice(0, 4).map((f) => f.id));
    }
  }, [funds, selectedIds.length]);

  function toggleFund(id) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  }

  const comparedFunds = funds.filter((f) => selectedIds.includes(f.id));

  const rows = [
    { label: 'NAV', getValue: (f) => f.nav, mono: true },
    { label: 'NAV Date', getValue: (f) => f.navDate, mono: true },
    { label: 'Expense Ratio', getValue: (f) => f.expenseRatio, mono: true },
    { label: 'Exit Load', getValue: (f) => f.exitLoad, mono: false },
    { label: 'AUM', getValue: (f) => f.aum, mono: true },
    { label: 'Riskometer', getValue: (f) => f.riskometer, mono: false },
    { label: '1Y Return', getValue: (f) => f.historicalReturns?.['1Y'], mono: true },
    { label: '3Y Return', getValue: (f) => f.historicalReturns?.['3Y'], mono: true },
    { label: '5Y Return', getValue: (f) => f.historicalReturns?.['5Y'], mono: true },
    { label: 'Benchmark Index', getValue: (f) => f.benchmarkIndex, mono: false },
  ];

  return (
    <section id="compare" aria-labelledby="compare-heading" className="flex flex-col gap-6">
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="compare-heading" className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
            Interactive Fund Comparison Matrix
          </h2>
          <p className="font-body text-sm text-on-surface-variant">
            Select 2 to 5 funds to compare side by side. Missing metrics display as reported on the
            source page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Select funds to compare">
          {funds.map((f) => {
            const active = selectedIds.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => toggleFund(f.id)}
                aria-pressed={active}
                className={`px-4 py-2 rounded-full border font-label text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-primary bg-primary text-white shadow-xs'
                    : 'border-blue-300/30 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {shortLabel(f.name)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-label text-xs font-medium text-on-surface-variant">
                  Metric
                </th>
                {comparedFunds.map((f) => (
                  <th key={f.id} scope="col" className="px-5 py-3.5 font-headline text-sm font-semibold text-on-surface">
                    {shortLabel(f.name)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {rows.map((row) => (
                <tr key={row.label} className="hover:bg-surface-container-low/50">
                  <td className="px-5 py-3.5 font-label text-sm font-semibold text-on-surface">
                    {row.label}
                  </td>
                  {comparedFunds.map((f) => {
                    const val = row.getValue(f);
                    if (!val) {
                      return (
                        <td key={f.id} className="px-5 py-3.5 font-body text-xs text-on-surface-variant italic">
                          {MISSING}
                        </td>
                      );
                    }
                    return (
                      <td
                        key={f.id}
                        className={`px-5 py-3.5 text-on-surface ${
                          row.mono ? 'font-mono text-sm tabular-nums' : 'font-body text-sm'
                        }`}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
