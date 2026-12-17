const PARAMETER_DEFS = [
  { key: 'nav', frequency: 'daily', dateField: 'navDate' },
  { key: 'navDate', frequency: 'daily', dateField: 'navDate' },
  { key: 'dailyNavChange', frequency: 'daily', dateField: 'navDate' },
  { key: 'historicalReturns', frequency: 'daily', dateField: 'navDate' },
  { key: 'aum', frequency: 'periodic', dateField: 'navDate' },
  { key: 'expenseRatio', frequency: 'periodic', dateField: null },
  { key: 'exitLoad', frequency: 'periodic', dateField: null },
  { key: 'fundManager', frequency: 'periodic', dateField: null },
  { key: 'benchmarkIndex', frequency: 'periodic', dateField: null },
  { key: 'riskometer', frequency: 'periodic', dateField: null },
  { key: 'majorHoldings', frequency: 'monthly', dateField: 'holdingsDate' },
  { key: 'minimumInvestment', frequency: 'periodic', dateField: null },
  { key: 'investmentObjective', frequency: 'periodic', dateField: null },
  { key: 'category', frequency: 'periodic', dateField: null },
  { key: 'taxInformation', frequency: 'periodic', dateField: null },
  { key: 'otherDetails', frequency: 'periodic', dateField: null },
];

function isMissing(val) {
  if (val === null || val === undefined || val === '') return true;
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === 'object') {
    return Object.values(val).every((v) => v === null || v === undefined || v === '');
  }
  return false;
}

function stableSerialize(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) {
    return `[${val.map(stableSerialize).join(',')}]`;
  }
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize(val[k])}`).join(',')}}`;
}

function appendUniqueByKey(list, entry, keyFn, limit = 90) {
  const arr = Array.isArray(list) ? [...list] : [];
  const key = keyFn(entry);
  const existingIdx = arr.findIndex((item) => keyFn(item) === key);
  if (existingIdx >= 0) {
    arr[existingIdx] = entry;
  } else {
    arr.push(entry);
  }
  return arr.slice(-limit);
}

/**
 * Compares newly extracted fund parameters against previously stored fund data,
 * prevents overwriting valid data with missing/null values, records change logs,
 * and preserves historical snapshots.
 */
export function mergeFundWithChangeDetection(existingFund, newFund, retrievalTimestamp) {
  const nowIso = retrievalTimestamp || newFund.retrievalTimestamp || new Date().toISOString();
  const prevHistory = existingFund?.history || {};
  const prevParamStatus = existingFund?.parameterStatus || {};
  const prevChangeLog = Array.isArray(existingFund?.changeLog) ? existingFund.changeLog : [];

  const merged = {
    ...(existingFund || {}),
    ...newFund,
    retrievalTimestamp: nowIso,
    lastSuccessfulRetrievalAt: nowIso,
    lastAttemptedRetrievalAt: nowIso,
    isStale: false,
    lastError: null,
  };

  const parameterStatus = {};
  const newChanges = [];

  for (const def of PARAMETER_DEFS) {
    const param = def.key;
    const prevVal = existingFund?.[param] ?? null;
    const incomingVal = newFund?.[param] ?? null;
    const prevStatus = prevParamStatus[param] || {};
    const dataDate = def.dateField ? merged[def.dateField] || newFund[def.dateField] || null : null;

    if (isMissing(incomingVal)) {
      if (!isMissing(prevVal)) {
        // Never overwrite valid existing data with null/missing values
        merged[param] = prevVal;
        parameterStatus[param] = {
          status: 'retained_on_missing',
          lastVerifiedAt: prevStatus.lastVerifiedAt || existingFund?.lastSuccessfulRetrievalAt || null,
          lastChangedAt: prevStatus.lastChangedAt || null,
          dataDate: prevStatus.dataDate || dataDate,
          sourceFrequency: def.frequency,
        };
      } else {
        merged[param] = null;
        parameterStatus[param] = {
          status: 'unavailable',
          lastVerifiedAt: nowIso,
          lastChangedAt: null,
          dataDate,
          sourceFrequency: def.frequency,
        };
      }
      continue;
    }

    const prevSig = stableSerialize(prevVal);
    const nextSig = stableSerialize(incomingVal);

    if (isMissing(prevVal)) {
      newChanges.push({
        parameter: param,
        changeType: 'added',
        previousValue: null,
        newValue: incomingVal,
        changeDate: dataDate,
        retrievalTimestamp: nowIso,
      });
      parameterStatus[param] = {
        status: 'updated',
        lastVerifiedAt: nowIso,
        lastChangedAt: nowIso,
        dataDate,
        sourceFrequency: def.frequency,
      };
    } else if (prevSig !== nextSig) {
      newChanges.push({
        parameter: param,
        changeType: 'modified',
        previousValue: prevVal,
        newValue: incomingVal,
        changeDate: dataDate,
        retrievalTimestamp: nowIso,
      });
      parameterStatus[param] = {
        status: 'updated',
        lastVerifiedAt: nowIso,
        lastChangedAt: nowIso,
        dataDate,
        sourceFrequency: def.frequency,
      };
    } else {
      parameterStatus[param] = {
        status: 'unchanged',
        lastVerifiedAt: nowIso,
        lastChangedAt: prevStatus.lastChangedAt || null,
        dataDate,
        sourceFrequency: def.frequency,
      };
    }
  }

  // Update historical series & snapshots
  let navHistory = Array.isArray(prevHistory.navHistory) ? [...prevHistory.navHistory] : [];
  if (!isMissing(merged.nav) && merged.navDate) {
    navHistory = appendUniqueByKey(
      navHistory,
      {
        nav: merged.nav,
        navNumeric: merged.navNumeric ?? null,
        dailyNavChange: merged.dailyNavChange ?? null,
        navDate: merged.navDate,
        retrievalTimestamp: nowIso,
      },
      (e) => e.navDate,
      90
    );
  }

  let returnsHistory = Array.isArray(prevHistory.returnsHistory)
    ? [...prevHistory.returnsHistory]
    : [];
  if (!isMissing(merged.historicalReturns) && merged.navDate) {
    returnsHistory = appendUniqueByKey(
      returnsHistory,
      {
        navDate: merged.navDate,
        returns: merged.historicalReturns,
        retrievalTimestamp: nowIso,
      },
      (e) => e.navDate,
      90
    );
  }

  let aumHistory = Array.isArray(prevHistory.aumHistory) ? [...prevHistory.aumHistory] : [];
  const aumChanged = newChanges.some((c) => c.parameter === 'aum');
  if (!isMissing(merged.aum) && (aumHistory.length === 0 || aumChanged)) {
    aumHistory = appendUniqueByKey(
      aumHistory,
      {
        aum: merged.aum,
        aumNumericCr: merged.aumNumericCr ?? null,
        date: merged.navDate || nowIso.slice(0, 10),
        retrievalTimestamp: nowIso,
      },
      (e) => `${e.date}::${e.aum}`,
      90
    );
  }

  const appendOnChange = (existingList, param, valueBuilder) => {
    const list = Array.isArray(existingList) ? [...existingList] : [];
    const change = newChanges.find((c) => c.parameter === param);
    if (change || (list.length === 0 && !isMissing(merged[param]))) {
      list.push(valueBuilder(change));
    }
    return list.slice(-30);
  };

  const expenseRatioHistory = appendOnChange(
    prevHistory.expenseRatioHistory,
    'expenseRatio',
    (change) => ({
      previous: change ? change.previousValue : null,
      current: merged.expenseRatio,
      changedAt: nowIso,
    })
  );

  const fundManagerHistory = appendOnChange(
    prevHistory.fundManagerHistory,
    'fundManager',
    (change) => ({
      previous: change ? change.previousValue : null,
      current: merged.fundManager,
      changedAt: nowIso,
    })
  );

  const exitLoadHistory = appendOnChange(
    prevHistory.exitLoadHistory,
    'exitLoad',
    (change) => ({
      previous: change ? change.previousValue : null,
      current: merged.exitLoad,
      changedAt: nowIso,
    })
  );

  const riskometerHistory = appendOnChange(
    prevHistory.riskometerHistory,
    'riskometer',
    (change) => ({
      previous: change ? change.previousValue : null,
      current: merged.riskometer,
      changedAt: nowIso,
    })
  );

  let portfolioSnapshots = Array.isArray(prevHistory.portfolioSnapshots)
    ? [...prevHistory.portfolioSnapshots]
    : [];
  if (!isMissing(merged.majorHoldings)) {
    const snapKey = `${merged.holdingsDate || 'unknown'}::${stableSerialize(merged.majorHoldings)}`;
    portfolioSnapshots = appendUniqueByKey(
      portfolioSnapshots,
      {
        holdingsDate: merged.holdingsDate || null,
        holdings: merged.majorHoldings,
        retrievalTimestamp: nowIso,
        snapshotKey: snapKey,
      },
      (e) => e.snapshotKey || `${e.holdingsDate || 'unknown'}::${stableSerialize(e.holdings)}`,
      24
    );
  }

  merged.parameterStatus = parameterStatus;
  merged.changeLog = [...prevChangeLog, ...newChanges].slice(-50);
  merged.history = {
    navHistory,
    returnsHistory,
    aumHistory,
    expenseRatioHistory,
    fundManagerHistory,
    exitLoadHistory,
    riskometerHistory,
    portfolioSnapshots,
  };

  return {
    mergedFund: merged,
    changesCount: newChanges.length,
    changes: newChanges,
  };
}
