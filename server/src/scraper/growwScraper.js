import axios from 'axios';
import * as cheerio from 'cheerio';
import { loadAllowedFundUrls } from './urlLoader.js';

const HTTP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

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

function formatPercent(val) {
  const num = toNullableNumber(val);
  if (num === null) return null;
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

function extractHistoricalReturns(mf) {
  const stats = Array.isArray(mf.return_stats) && mf.return_stats.length > 0
    ? mf.return_stats[0]
    : null;
  const simple = mf.simple_return || null;

  const r1y = formatPercent(stats?.return1y ?? simple?.return1y);
  const r3y = formatPercent(stats?.return3y ?? simple?.return3y);
  const r5y = formatPercent(stats?.return5y ?? simple?.return5y);
  const rAll = formatPercent(stats?.return_since_created ?? simple?.return_since_created);

  if (!r1y && !r3y && !r5y && !rAll) return null;

  return {
    '1Y': r1y,
    '3Y': r3y,
    '5Y': r5y,
    sinceLaunch: rAll,
  };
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
  const holdingsDate =
    Array.isArray(mf.holdings) && mf.holdings[0]?.portfolio_date
      ? String(mf.holdings[0].portfolio_date).slice(0, 10)
      : null;

  return {
    id: fundMeta.id,
    name: toNullableString(mf.scheme_name) || fundMeta.name,
    aliases: fundMeta.aliases,
    category: fundMeta.category,
    sourceUrl: fundMeta.sourceUrl,
    retrievalTimestamp,
    isStale: false,
    nav: formatNav(mf.nav),
    navNumeric: toNullableNumber(mf.nav),
    navDate: toNullableString(mf.nav_date),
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
      sip: toNullableNumber(mf.min_sip_investment) !== null
        ? `₹${toNullableNumber(mf.min_sip_investment)}`
        : null,
      lumpsum: toNullableNumber(mf.min_investment_amount) !== null
        ? `₹${toNullableNumber(mf.min_investment_amount)}`
        : null,
    },
    investmentObjective: toNullableString(mf.description),
    taxInformation: toNullableString(mf.category_info?.tax_impact),
    majorHoldings: extractMajorHoldings(mf),
    holdingsDate,
  };
}

/**
 * Scrapes all 5 predefined Groww URLs from data/funds_url.txt.
 * Supports partial failures gracefully by returning per-fund results and errors (EC-006).
 */
export async function scrapeAllFunds() {
  const fundMetaList = await loadAllowedFundUrls();
  const results = [];
  const errors = [];

  for (const meta of fundMetaList) {
    try {
      const record = await scrapeSingleFund(meta);
      results.push(record);
    } catch (err) {
      errors.push({
        id: meta.id,
        sourceUrl: meta.sourceUrl,
        error: err.message,
      });
    }
  }

  return { results, errors };
}
