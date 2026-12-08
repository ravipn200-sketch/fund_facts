import cron from 'node-cron';
import { ENV } from '../config/env.js';
import { scrapeAllFunds } from './growwScraper.js';
import { isStoreStale, loadStore, mergeFundRecords, saveStore } from '../data/store.js';

let isScraping = false;
let cronTask = null;

/**
 * Runs a single scrape-and-persist cycle with an in-flight mutex (EC-011).
 */
export async function refreshFundsData({ onUpdated } = {}) {
  if (isScraping) {
    return { skipped: true, reason: 'Scrape already in progress' };
  }

  isScraping = true;
  try {
    const existingStore = await loadStore();
    const { results, errors } = await scrapeAllFunds();

    if (results.length === 0 && !existingStore) {
      throw new Error(
        `All 5 Groww scrapes failed and no cached store exists: ${errors
          .map((e) => `${e.id}: ${e.error}`)
          .join('; ')}`
      );
    }

    const updatedStore = mergeFundRecords(existingStore, results, errors);
    await saveStore(updatedStore);

    if (typeof onUpdated === 'function') {
      await onUpdated(updatedStore);
    }

    return {
      skipped: false,
      scrapedCount: results.length,
      errorCount: errors.length,
      lastUpdated: updatedStore.lastUpdated,
    };
  } finally {
    isScraping = false;
  }
}

/**
 * Initializes startup data (scraping immediately if missing or stale) and schedules
 * the daily cron job so the backend always serves current values (EC-009, EC-010).
 */
export async function initScheduler({ onUpdated } = {}) {
  const existingStore = await loadStore();

  if (isStoreStale(existingStore)) {
    try {
      await refreshFundsData({ onUpdated });
    } catch (err) {
      console.error('[Scheduler] Initial refresh failed:', err.message);
    }
  } else if (typeof onUpdated === 'function') {
    await onUpdated(existingStore);
  }

  if (cronTask) {
    cronTask.stop();
  }

  if (!cron.validate(ENV.CRON_SCHEDULE)) {
    console.error(`[Scheduler] Invalid CRON_SCHEDULE "${ENV.CRON_SCHEDULE}", skipping cron registration.`);
    return null;
  }

  cronTask = cron.schedule(
    ENV.CRON_SCHEDULE,
    async () => {
      try {
        const summary = await refreshFundsData({ onUpdated });
        console.log('[Scheduler] Daily refresh completed:', summary);
      } catch (err) {
        console.error('[Scheduler] Daily refresh failed:', err.message);
      }
    },
    { timezone: ENV.CRON_TIMEZONE }
  );

  return cronTask;
}
