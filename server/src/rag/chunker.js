const MISSING_TEXT = 'Not available on the fund page.';

function formatOrMissing(value) {
  if (value === null || value === undefined || value === '') {
    return MISSING_TEXT;
  }
  return String(value);
}

/**
 * Converts a single fund record into structured, metadata-tagged text chunks.
 */
export function chunkFundRecord(fund) {
  const baseMeta = {
    fundId: fund.id,
    fundName: fund.name,
    aliases: fund.aliases || [],
    sourceUrl: fund.sourceUrl,
    retrievalTimestamp: fund.retrievalTimestamp,
    isStale: Boolean(fund.isStale),
  };

  const returnsObj = fund.historicalReturns;
  const returnsText = returnsObj
    ? `1D: ${formatOrMissing(returnsObj['1D'])}, 1W: ${formatOrMissing(
        returnsObj['1W']
      )}, 1M: ${formatOrMissing(returnsObj['1M'])}, 3M: ${formatOrMissing(
        returnsObj['3M']
      )}, 6M: ${formatOrMissing(returnsObj['6M'])}, 1Y: ${formatOrMissing(
        returnsObj['1Y']
      )}, 3Y: ${formatOrMissing(returnsObj['3Y'])}, 5Y: ${formatOrMissing(
        returnsObj['5Y']
      )}, Since Launch: ${formatOrMissing(returnsObj.sinceLaunch)}`
    : MISSING_TEXT;

  const minSip = formatOrMissing(fund.minimumInvestment?.sip);
  const minLumpsum = formatOrMissing(fund.minimumInvestment?.lumpsum);

  const holdingsText =
    Array.isArray(fund.majorHoldings) && fund.majorHoldings.length > 0
      ? fund.majorHoldings
          .map((h) =>
            h.allocationPercent !== null
              ? `${h.company} (${h.allocationPercent}%${h.sector ? `, ${h.sector}` : ''})`
              : h.company
          )
          .join('; ')
      : MISSING_TEXT;

  return [
    {
      ...baseMeta,
      id: `${fund.id}::overview_nav`,
      fieldGroup: 'overview_nav',
      dataDate: fund.navDate || null,
      keywords: ['nav', 'net asset value', 'price', 'category', 'name', 'date'],
      text: [
        `Fund Name: ${fund.name}`,
        `Category: ${formatOrMissing(fund.category)}`,
        `NAV: ${formatOrMissing(fund.nav)}`,
        `Daily NAV Change: ${formatOrMissing(fund.dailyNavChange)}`,
        `NAV Date: ${formatOrMissing(fund.navDate)}`,
        `ISIN: ${formatOrMissing(fund.otherDetails?.isin)}`,
      ].join('\n'),
    },
    {
      ...baseMeta,
      id: `${fund.id}::fees_minimums`,
      fieldGroup: 'fees_minimums',
      dataDate: fund.navDate || null,
      keywords: [
        'expense ratio',
        'fee',
        'charges',
        'exit load',
        'redemption',
        'minimum investment',
        'sip',
        'lumpsum',
      ],
      text: [
        `Fund Name: ${fund.name}`,
        `Expense Ratio: ${formatOrMissing(fund.expenseRatio)}`,
        `Exit Load: ${formatOrMissing(fund.exitLoad)}`,
        `Minimum SIP Investment: ${minSip}`,
        `Minimum Lumpsum Investment: ${minLumpsum}`,
      ].join('\n'),
    },
    {
      ...baseMeta,
      id: `${fund.id}::management_aum_risk`,
      fieldGroup: 'management_aum_risk',
      dataDate: fund.navDate || null,
      keywords: [
        'fund manager',
        'manager',
        'who manages',
        'aum',
        'assets under management',
        'fund size',
        'benchmark',
        'index',
        'risk',
        'riskometer',
      ],
      text: [
        `Fund Name: ${fund.name}`,
        `Fund Manager: ${formatOrMissing(fund.fundManager)}`,
        `Assets Under Management (AUM): ${formatOrMissing(fund.aum)}`,
        `Benchmark Index: ${formatOrMissing(fund.benchmarkIndex)}`,
        `Riskometer Level: ${formatOrMissing(fund.riskometer)}`,
      ].join('\n'),
    },
    {
      ...baseMeta,
      id: `${fund.id}::returns_objective`,
      fieldGroup: 'returns_objective',
      dataDate: fund.navDate || null,
      keywords: [
        'return',
        'returns',
        'historical returns',
        'performance',
        '1y',
        '3y',
        '5y',
        'objective',
        'investment objective',
        'goal',
      ],
      text: [
        `Fund Name: ${fund.name}`,
        `Historical Returns: ${returnsText}`,
        `Investment Objective: ${formatOrMissing(fund.investmentObjective)}`,
      ].join('\n'),
    },
    {
      ...baseMeta,
      id: `${fund.id}::tax_holdings`,
      fieldGroup: 'tax_holdings',
      dataDate: fund.holdingsDate || fund.navDate || null,
      keywords: [
        'tax',
        'taxation',
        'capital gains',
        'holdings',
        'portfolio',
        'stocks',
        'companies',
        'allocation',
      ],
      text: [
        `Fund Name: ${fund.name}`,
        `Tax Information: ${formatOrMissing(fund.taxInformation)}`,
        `Major Portfolio Holdings${
          fund.holdingsDate ? ` (as of ${fund.holdingsDate})` : ''
        }: ${holdingsText}`,
      ].join('\n'),
    },
  ];
}

/**
 * Converts the full funds_data.json store into an array of chunks.
 */
export function buildChunksFromStore(store) {
  if (!store || !Array.isArray(store.funds)) return [];
  return store.funds.flatMap((fund) => chunkFundRecord(fund));
}
