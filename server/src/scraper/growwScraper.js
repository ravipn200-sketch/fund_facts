import axios from 'axios';
import * as cheerio from 'cheerio';
import { loadAllowedFundUrls } from './urlLoader.js';

const HTTP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toNullableString = (val) => {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  return str.length > 0 ? str : null;
};

const toNullableNumber = (val) => {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

function formatCurrencyCr(aumVal) {
  const num = toNullableNumber(aumVal);
  if (num === null) return null;
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
}

function formatNav(navVal) {
  const num = toNullableNumber(navVal);
  if (num === null) return null;
  return `₹${num}`;
}

function formatPercent(val, { signed = false } = {}) {
  const num = toNullableNumber(val);
  if (num === null) return null;
  if (signed && num > 0) return `+${num}%`;
  return `${num}%`;
}

function extractFundManagers(mf) {
  if (Array.isArray(mf.fund_manager_details) && mf.fund_manager_details.length > 0) {
    const names = mf.fund_manager_details
      .map((m) => toNullableString(m?.person_name || m?.name))
      .filter(Boolean);
    if (names.length > 0) {
      return [...new Set(names)].join(', ');
    }
  }
  return toNullableString(mf.fund_manager);
}

/**
 * Extracts all available return periods (1D, 1W, 1M, 3M, 6M, 1Y, 3Y, 5Y, sinceLaunch).
 */
function extractHistoricalReturns(mf) {
  const stats =
    Array.isArray(mf.return_stats) && mf.return_stats.length > 0 ? mf.return_stats[0] : null;
  const simple = mf.simple_return || null;

  const returns = {
    '1D': formatPercent(simple?.return1d ?? stats?.return1d),
    '1W': formatPercent(simple?.return1w ?? stats?.return1w),
    '1M': formatPercent(simple?.return1m ?? stats?.return1m),
    '3M': formatPercent(simple?.return3m ?? stats?.return3m),
    '6M': formatPercent(simple?.return6m ?? stats?.return6m),
    '1Y': formatPercent(stats?.return1y ?? simple?.return1y),
    '3Y': formatPercent(stats?.return3y ?? simple?.return3y),
    '5Y': formatPercent(stats?.return5y ?? simple?.return5y),
    sinceLaunch: formatPercent(stats?.return_since_created ?? simple?.return_since_created),
  };

  const hasAny = Object.values(returns).some((v) => v !== null);
  return hasAny ? returns : null;
}

function extractMajorHoldings(mf, limit = 10) {
  if (!Array.isArray(mf.holdings) || mf.holdings.length === 0) return null;
  const holdings = mf.holdings
    .slice(0, limit)
    .map((h) => ({
      company: toNullableString(h.company_name),
      sector: toNullableString(h.sector_name),
      instrument: toNullableString(h.instrument_name),
      allocationPercent: toNullableNumber(h.corpus_per),
    }))
    .filter((h) => h.company !== null);

  return holdings.length > 0 ? holdings : null;
}

function isRetryableError(err) {
  const status = err?.response?.status;
  if (status === 404 || status === 403 || status === 400) return false;
  return status === 429 || (status >= 500 && status < 600) || !status;
}

/**
 * Scrapes a single approved Groww mutual fund page and returns normalized fund data.
 */
export async function scrapeSingleFund(fundMeta) {
  const retrievalTimestamp = new Date().toISOString();

  const response = await axios.get(fundMeta.sourceUrl, {
    headers: HTTP_HEADERS,
    timeout: 20000,
  });

  const $ = cheerio.load(response.data);
  const nextDataRaw = $('script#__NEXT_DATA__').html();

  if (!nextDataRaw) {
    throw new Error(`Missing __NEXT_DATA__ script on ${fundMeta.sourceUrl}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(nextDataRaw);
  } catch (err) {
    throw new Error(`Invalid __NEXT_DATA__ JSON on ${fundMeta.sourceUrl}: ${err.message}`);
  }

  const mf = parsed?.props?.pageProps?.mfServerSideData;
  if (!mf || typeof mf !== 'object') {
    throw new Error(`Missing mfServerSideData on ${fundMeta.sourceUrl}`);
  }

  const returnStat0 = Array.isArray(mf.return_stats) ? mf.return_stats[0] : null;
  const simple = mf.simple_return || null;
  const holdingsDate =
    Array.isArray(mf.holdings) && mf.holdings[0]?.portfolio_date
      ? String(mf.holdings[0].portfolio_date).slice(0, 10)
      : null;

  const category =
    toNullableString(mf.sub_category) ||
    toNullableString(mf.category_info?.sub_type) ||
    toNullableString(mf.category) ||
    fundMeta.category ||
    'Mutual Fund';

  const dailyNavChangeNumeric = toNullableNumber(simple?.return1d ?? returnStat0?.return1d);

  return {
    id: fundMeta.id,
    name: toNullableString(mf.scheme_name) || fundMeta.name,
    aliases: fundMeta.aliases,
    category,
    sourceUrl: fundMeta.sourceUrl,
    retrievalTimestamp,
    lastSuccessfulRetrievalAt: retrievalTimestamp,
    lastAttemptedRetrievalAt: retrievalTimestamp,
    isStale: false,
    nav: formatNav(mf.nav),
    navNumeric: toNullableNumber(mf.nav),
    navDate: toNullableString(mf.nav_date),
    dailyNavChange: formatPercent(dailyNavChangeNumeric, { signed: true }),
    dailyNavChangeNumeric,
    aum: formatCurrencyCr(mf.aum ?? returnStat0?.aum),
    aumNumericCr: toNullableNumber(mf.aum ?? returnStat0?.aum),
    expenseRatio: formatPercent(mf.expense_ratio),
    expenseRatioNumeric: toNullableNumber(mf.expense_ratio),
    exitLoad: toNullableString(mf.exit_load),
    fundManager: extractFundManagers(mf),
    benchmarkIndex: toNullableString(mf.benchmark_name || mf.benchmark),
    historicalReturns: extractHistoricalReturns(mf),
    riskometer: toNullableString(returnStat0?.risk || mf.nfo_risk),
    minimumInvestment: {
      sip:
        toNullableNumber(mf.min_sip_investment) !== null
          ? `₹${toNullableNumber(mf.min_sip_investment)}`
          : null,
      lumpsum:
        toNullableNumber(mf.min_investment_amount) !== null
          ? `₹${toNullableNumber(mf.min_investment_amount)}`
          : null,
    },
    investmentObjective: toNullableString(mf.description),
    taxInformation: toNullableString(mf.category_info?.tax_impact),
    majorHoldings: extractMajorHoldings(mf),
    holdingsDate,
    otherDetails: {
      isin: toNullableString(mf.isin),
      schemeCode: toNullableString(mf.scheme_code),
      fundHouse: toNullableString(mf.fund_house || mf.amc),
      launchDate: toNullableString(mf.launch_date),
      planType: toNullableString(mf.plan_type),
      stampDuty: toNullableString(mf.stamp_duty),
      lockIn: toNullableString(mf.lock_in),
      portfolioTurnover: toNullableString(mf.portfolio_turnover),
      growwRating: toNullableNumber(mf.groww_rating),
      crisilRating: toNullableString(mf.crisil_rating),
    },
  };
}

/**
 * Wraps scrapeSingleFund with exponential backoff for transient errors & rate limits.
 */
export async function scrapeSingleFundWithRetry(
  fundMeta,
  { maxRetries = 3, baseDelayMs = 1500, fetcher = scrapeSingleFund } = {}
) {
  let attempt = 0;
  while (true) {
    try {
      return await fetcher(fundMeta);
    } catch (err) {
      if (attempt >= maxRetries || !isRetryableError(err)) {
        throw err;
      }
      const waitMs = baseDelayMs * Math.pow(2, attempt);
      attempt += 1;
      await sleep(waitMs);
    }
  }
}

/**
 * Scrapes all approved Groww URLs from data/funds_url.txt with bounded concurrency
 * and polite delays between batches to respect Groww rate limits.
 */
export async function scrapeAllFunds({ concurrency = 2, batchDelayMs = 900, fetcher } = {}) {
  const fundMetaList = await loadAllowedFundUrls();
  const results = [];
  const errors = [];

  for (let i = 0; i < fundMetaList.length; i += concurrency) {
    const batch = fundMetaList.slice(i, i + concurrency);
    const settled = await Promise.allSettled(
      batch.map(async (meta) => ({
        meta,
        record: await scrapeSingleFundWithRetry(meta, { fetcher }),
      }))
    );

    settled.forEach((outcome, idx) => {
      const meta = batch[idx];
      if (outcome.status === 'fulfilled') {
        results.push(outcome.value.record);
      } else {
        errors.push({
          id: meta.id,
          sourceUrl: meta.sourceUrl,
          error: outcome.reason?.message || 'Unknown scrape error',
          timestamp: new Date().toISOString(),
        });
      }
    });

    if (i + concurrency < fundMetaList.length && batchDelayMs > 0) {
      await sleep(batchDelayMs);
    }
  }

  return { results, errors };
}
