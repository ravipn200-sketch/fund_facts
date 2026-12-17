import cron from 'node-cron';
import { ENV } from '../config/env.js';
import { scrapeAllFunds } from './growwScraper.js';
import { loadAllowedFundUrls } from './urlLoader.js';
import { isStoreStale, loadStore, mergeFundRecords, saveStore } from '../data/store.js';

let isScraping = false;
let morningTask = null;
let eveningNavTask = null;
let lastRunSummary = null;

function todayLabelInTimezone(timeZone = ENV.CRON_TIMEZONE || 'Asia/Kolkata') {
  const d = new Date();
  const parts = d
    .toLocaleDateString('en-GB', { timeZone, day: '2-digit', month: 'short', year: 'numeric' })
    .split(' ');
  return parts.join('-'); // e.g. "09-Dec-2026" matching Groww nav_date
}

function allFundsHaveTodaysNav(store) {
  if (!store || !Array.isArray(store.funds) || store.funds.length === 0) return false;
  const todayStr = todayLabelInTimezone();
  return store.funds.every((f) => f.navDate === todayStr && !f.isStale);
}

/**
 * Runs a single scrape-and-persist cycle with an in-flight mutex (EC-011).
 * In 'nav_window' mode, skips politely if all funds already reflect today's published NAV.
 */
export async function refreshFundsData({
  onUpdated,
  mode = 'full',
  scraper = scrapeAllFunds,
  storeFile = ENV.DATA_STORE_FILE,
} = {}) {
  if (isScraping) {
    return { skipped: true, reason: 'Scrape already in progress' };
  }

  isScraping = true;
  try {
    const existingStore = await loadStore(storeFile);

    if (mode === 'nav_window' && allFundsHaveTodaysNav(existingStore)) {
      lastRunSummary = {
        skipped: true,
        reason: 'All funds already have today published NAV',
        mode,
        timestamp: new Date().toISOString(),
      };
      return lastRunSummary;
    }

    const { results, errors } = await scraper();

    if (results.length === 0 && !existingStore) {
      throw new Error(
        `All Groww scrapes failed and no cached store exists: ${errors
          .map((e) => `${e.id}: ${e.error}`)
          .join('; ')}`
      );
    }

    const updatedStore = mergeFundRecords(existingStore, results, errors);
    await saveStore(updatedStore, storeFile);

    if (typeof onUpdated === 'function') {
      await onUpdated(updatedStore);
    }

    lastRunSummary = {
      skipped: false,
      mode,
      scrapedCount: results.length,
      errorCount: errors.length,
      changesDetected: updatedStore.totalChangesDetected || 0,
      lastUpdated: updatedStore.lastUpdated,
    };

    return lastRunSummary;
  } finally {
    isScraping = false;
  }
}

export function stopScheduler() {
  if (morningTask) {
    morningTask.stop();
    morningTask = null;
  }
  if (eveningNavTask) {
    eveningNavTask.stop();
    eveningNavTask = null;
  }
}

export function getSchedulerStatus() {
  return {
    isScraping,
    timezone: ENV.CRON_TIMEZONE,
    schedules: {
      dailyFullSync: ENV.CRON_SCHEDULE,
      eveningNavWindow: ENV.NAV_EVENING_CRON_SCHEDULE,
    },
    activeJobs: {
      dailyFullSync: Boolean(morningTask),
      eveningNavWindow: Boolean(eveningNavTask),
    },
    lastRunSummary,
  };
}

/**
 * Initializes startup data (recovering immediately if missing or stale after restart)
 * and registers both the daily full sync and 30-min evening NAV refresh window.
 */
export async function initScheduler({
  onUpdated,
  scraper = scrapeAllFunds,
  storeFile = ENV.DATA_STORE_FILE,
  urlLoader = loadAllowedFundUrls,
} = {}) {
  const existingStore = await loadStore(storeFile);
  let expectedCount = 5;
  try {
    const allowed = await urlLoader();
    expectedCount = allowed.length;
  } catch {
    expectedCount = 5;
  }

  if (isStoreStale(existingStore, { expectedCount })) {
    try {
      await refreshFundsData({ onUpdated, mode: 'startup', scraper, storeFile });
    } catch (err) {
      console.error('[Scheduler] Initial refresh failed:', err.message);
    }
  } else if (typeof onUpdated === 'function') {
    await onUpdated(existingStore);
  }

  // Prevent duplicate scheduled jobs on re-init
  stopScheduler();

  if (cron.validate(ENV.CRON_SCHEDULE)) {
    morningTask = cron.schedule(
      ENV.CRON_SCHEDULE,
      async () => {
        try {
          const summary = await refreshFundsData({ onUpdated, mode: 'daily_full', scraper, storeFile });
          console.log('[Scheduler] Daily full refresh completed:', summary);
        } catch (err) {
          console.error('[Scheduler] Daily full refresh failed:', err.message);
        }
      },
      { timezone: ENV.CRON_TIMEZONE }
    );
  } else {
    console.error(`[Scheduler] Invalid CRON_SCHEDULE "${ENV.CRON_SCHEDULE}".`);
  }

  if (cron.validate(ENV.NAV_EVENING_CRON_SCHEDULE)) {
    eveningNavTask = cron.schedule(
      ENV.NAV_EVENING_CRON_SCHEDULE,
      async () => {
        try {
          const summary = await refreshFundsData({ onUpdated, mode: 'nav_window', scraper, storeFile });
          console.log('[Scheduler] Evening NAV check completed:', summary);
        } catch (err) {
          console.error('[Scheduler] Evening NAV check failed:', err.message);
        }
      },
      { timezone: ENV.CRON_TIMEZONE }
    );
  } else {
    console.error(`[Scheduler] Invalid NAV_EVENING_CRON_SCHEDULE "${ENV.NAV_EVENING_CRON_SCHEDULE}".`);
  }

  return { morningTask, eveningNavTask };
}
