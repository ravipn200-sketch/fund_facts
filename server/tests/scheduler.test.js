import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { mergeFundWithChangeDetection } from '../src/data/changeDetector.js';
import { isTimestampStale, loadStore, mergeFundRecords } from '../src/data/store.js';
import { scrapeSingleFundWithRetry } from '../src/scraper/growwScraper.js';
import {
  getSchedulerStatus,
  initScheduler,
  refreshFundsData,
  stopScheduler,
} from '../src/scraper/scheduler.js';

const TMP_DIR = path.join(os.tmpdir(), `fundfacts-sched-test-${Date.now()}`);

function makeFundSnapshot(overrides = {}) {
  return {
    id: 'test-fund',
    name: 'Test Mutual Fund Direct Growth',
    category: 'Mid Cap Equity',
    sourceUrl: 'https://groww.in/mutual-funds/test-fund',
    retrievalTimestamp: '2026-12-09T10:00:00.000Z',
    nav: '₹100.00',
    navNumeric: 100,
    navDate: '08-Dec-2026',
    dailyNavChange: '+0.5%',
    historicalReturns: { '1D': '0.5%', '1Y': '15.2%', '3Y': '18.1%', '5Y': '20.4%' },
    aum: '₹10,000 Cr',
    aumNumericCr: 10000,
    expenseRatio: '0.75%',
    exitLoad: '1% within 1 year',
    fundManager: 'Manager A',
    benchmarkIndex: 'NIFTY Midcap 150 TRI',
    riskometer: 'Very High',
    majorHoldings: [{ company: 'Alpha Ltd', allocationPercent: 5.2 }],
    holdingsDate: '2026-11-30',
    minimumInvestment: { sip: '₹100', lumpsum: '₹100' },
    investmentObjective: 'Long-term growth',
    taxInformation: 'STCG 20%, LTCG 12.5%',
    otherDetails: { isin: 'INF0001' },
    ...overrides,
  };
}

after(async () => {
  stopScheduler();
  await fs.rm(TMP_DIR, { recursive: true, force: true }).catch(() => {});
});

describe('Scheduler, Change Detection & Historical Preservation', () => {
  it('detects NAV change and preserves historical NAV snapshots', () => {
    const day1 = mergeFundWithChangeDetection(null, makeFundSnapshot()).mergedFund;
    const day2Res = mergeFundWithChangeDetection(
      day1,
      makeFundSnapshot({
        retrievalTimestamp: '2026-12-09T16:00:00.000Z',
        nav: '₹102.50',
        navNumeric: 102.5,
        navDate: '09-Dec-2026',
        dailyNavChange: '+2.5%',
      })
    );

    assert.equal(day2Res.mergedFund.nav, '₹102.50');
    assert.equal(day2Res.mergedFund.parameterStatus.nav.status, 'updated');
    assert.equal(day2Res.mergedFund.history.navHistory.length, 2);
    assert.equal(day2Res.mergedFund.history.returnsHistory.length, 2);
  });

  it('does not create duplicate change logs or history entries when values are unchanged', () => {
    const day1 = mergeFundWithChangeDetection(null, makeFundSnapshot()).mergedFund;
    const day2Res = mergeFundWithChangeDetection(
      day1,
      makeFundSnapshot({ retrievalTimestamp: '2026-12-09T12:00:00.000Z' })
    );

    assert.equal(day2Res.changesCount, 0);
    assert.equal(day2Res.mergedFund.parameterStatus.nav.status, 'unchanged');
    assert.equal(day2Res.mergedFund.history.navHistory.length, 1);
    assert.equal(day2Res.mergedFund.history.expenseRatioHistory.length, 1);
  });

  it('detects AUM, expense ratio, fund manager, and portfolio snapshot changes', () => {
    const day1 = mergeFundWithChangeDetection(null, makeFundSnapshot()).mergedFund;
    const day2Res = mergeFundWithChangeDetection(
      day1,
      makeFundSnapshot({
        retrievalTimestamp: '2026-12-10T06:00:00.000Z',
        aum: '₹10,450 Cr',
        aumNumericCr: 10450,
        expenseRatio: '0.68%',
        fundManager: 'Manager B',
        majorHoldings: [{ company: 'Beta Ltd', allocationPercent: 6.1 }],
        holdingsDate: '2026-12-09',
      })
    );

    const changedParams = day2Res.changes.map((c) => c.parameter);
    assert.ok(changedParams.includes('aum'));
    assert.ok(changedParams.includes('expenseRatio'));
    assert.ok(changedParams.includes('fundManager'));
    assert.ok(changedParams.includes('majorHoldings'));
    assert.equal(day2Res.mergedFund.history.aumHistory.length, 2);
    assert.equal(day2Res.mergedFund.history.expenseRatioHistory.length, 2);
    assert.equal(day2Res.mergedFund.history.fundManagerHistory.length, 2);
    assert.equal(day2Res.mergedFund.history.portfolioSnapshots.length, 2);
  });

  it('never overwrites valid stored data with null or missing incoming values', () => {
    const day1 = mergeFundWithChangeDetection(null, makeFundSnapshot()).mergedFund;
    const day2Res = mergeFundWithChangeDetection(
      day1,
      makeFundSnapshot({
        nav: null,
        expenseRatio: null,
        fundManager: '',
        majorHoldings: null,
      })
    );

    assert.equal(day2Res.mergedFund.nav, '₹100.00');
    assert.equal(day2Res.mergedFund.expenseRatio, '0.75%');
    assert.equal(day2Res.mergedFund.fundManager, 'Manager A');
    assert.equal(day2Res.mergedFund.majorHoldings.length, 1);
    assert.equal(day2Res.mergedFund.parameterStatus.nav.status, 'retained_on_missing');
  });

  it('preserves valid data and logs per-fund failure when extraction fails', () => {
    const day1 = mergeFundWithChangeDetection(null, makeFundSnapshot()).mergedFund;
    const store1 = { lastUpdated: '2026-12-09T06:00:00.000Z', funds: [day1] };
    const merged = mergeFundRecords(store1, [], [
      {
        id: 'test-fund',
        sourceUrl: 'https://groww.in/mutual-funds/test-fund',
        error: 'Request timeout',
        timestamp: '2026-12-09T18:30:00.000Z',
      },
    ]);

    assert.equal(merged.funds[0].nav, '₹100.00');
    assert.equal(merged.funds[0].isStale, true);
    assert.equal(merged.funds[0].lastError, 'Request timeout');
    assert.equal(merged.funds[0].failureLog.length, 1);
    assert.equal(merged.failureHistory.length, 1);
  });

  it('flags delayed / prior-day timestamps as stale', () => {
    assert.equal(isTimestampStale('2026-12-08T10:00:00.000Z'), true);
    assert.equal(isTimestampStale(null), true);
    assert.equal(isTimestampStale(new Date().toISOString()), false);
  });

  it('retries transient 503 errors with backoff and skips retry on 404', async () => {
    let attempts503 = 0;
    const result = await scrapeSingleFundWithRetry(
      { id: 'test-fund', sourceUrl: 'https://groww.in/mutual-funds/test-fund' },
      {
        maxRetries: 2,
        baseDelayMs: 10,
        fetcher: async () => {
          attempts503 += 1;
          if (attempts503 < 2) {
            const err = new Error('503 Service Unavailable');
            err.response = { status: 503 };
            throw err;
          }
          return makeFundSnapshot();
        },
      }
    );
    assert.equal(attempts503, 2);
    assert.equal(result.nav, '₹100.00');

    let attempts404 = 0;
    await assert.rejects(
      scrapeSingleFundWithRetry(
        { id: 'missing-fund', sourceUrl: 'https://groww.in/mutual-funds/missing-fund' },
        {
          maxRetries: 2,
          baseDelayMs: 10,
          fetcher: async () => {
            attempts404 += 1;
            const err = new Error('404 Not Found');
            err.response = { status: 404 };
            throw err;
          },
        }
      )
    );
    assert.equal(attempts404, 1);
  });

  it('recovers scheduled jobs and refreshes stale data on server restart without duplicates', async () => {
    await fs.mkdir(TMP_DIR, { recursive: true });
    const storeFile = path.join(TMP_DIR, 'funds_data.json');
    let scrapeCount = 0;

    await initScheduler({
      storeFile,
      urlLoader: async () => [{ id: 'test-fund', sourceUrl: 'https://groww.in/mutual-funds/test-fund' }],
      scraper: async () => {
        scrapeCount += 1;
        return {
          results: [makeFundSnapshot({ retrievalTimestamp: new Date().toISOString() })],
          errors: [],
        };
      },
    });

    const status1 = getSchedulerStatus();
    assert.equal(scrapeCount, 1);
    assert.equal(status1.activeJobs.dailyFullSync, true);
    assert.equal(status1.activeJobs.eveningNavWindow, true);

    const saved = await loadStore(storeFile);
    assert.equal(saved.funds.length, 1);

    // Calling refreshFundsData in nav_window mode skips if today's NAV is already present
    const todayParts = new Date()
      .toLocaleDateString('en-GB', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
      .split(' ')
      .join('-');

    await refreshFundsData({
      storeFile,
      scraper: async () => ({
        results: [makeFundSnapshot({ navDate: todayParts, retrievalTimestamp: new Date().toISOString() })],
        errors: [],
      }),
    });

    const skippedRes = await refreshFundsData({
      mode: 'nav_window',
      storeFile,
      scraper: async () => {
        throw new Error('Should not scrape again when today NAV is already present');
      },
    });
    assert.equal(skippedRes.skipped, true);

    stopScheduler();
  });
});
