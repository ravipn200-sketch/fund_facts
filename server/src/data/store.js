import fs from 'node:fs/promises';
import path from 'node:path';
import { ENV } from '../config/env.js';
import { mergeFundWithChangeDetection } from './changeDetector.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const SEED_STORE_FILE = new URL('./seed_funds.json', import.meta.url);

function getDateKeyInTimezone(dateOrIso, timeZone = ENV.CRON_TIMEZONE || 'Asia/Kolkata') {
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-CA', { timeZone });
}

/**
 * Reads and validates the persisted funds_data.json store.
 * Falls back to the bundled seed_funds.json when the default runtime store
 * does not exist yet (e.g. fresh container / ephemeral Render deploy).
 */
export async function loadStore(filePath = ENV.DATA_STORE_FILE) {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.funds)) {
      return null;
    }
    return parsed;
  } catch {
    if (filePath === ENV.DATA_STORE_FILE) {
      try {
        const seedRaw = await fs.readFile(SEED_STORE_FILE, 'utf-8');
        const seedParsed = JSON.parse(seedRaw);
        if (seedParsed && Array.isArray(seedParsed.funds) && seedParsed.funds.length > 0) {
          return seedParsed;
        }
      } catch {
        // Seed file not available
      }
    }
    return null;
  }
}

/**
 * Atomically writes the store to disk using a temporary file rename (EC-008).
 */
export async function saveStore(data, filePath = ENV.DATA_STORE_FILE) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmpPath, filePath);
}

/**
 * Merges newly scraped fund records with any existing records using parameter-level
 * change detection and historical preservation. Partial scrape failures preserve
 * the last known valid data, update lastAttemptedRetrievalAt, and log errors.
 */
export function mergeFundRecords(existingStore, newResults, errors) {
  const attemptIso = new Date().toISOString();
  const existingMap = new Map((existingStore?.funds || []).map((fund) => [fund.id, fund]));
  const errorMap = new Map(errors.map((e) => [e.id, e]));

  const mergedMap = new Map(existingMap);
  let totalChangesDetected = 0;

  for (const record of newResults) {
    const existingFund = existingMap.get(record.id) || null;
    const { mergedFund, changesCount } = mergeFundWithChangeDetection(
      existingFund,
      record,
      record.retrievalTimestamp || attemptIso
    );
    totalChangesDetected += changesCount;
    mergedMap.set(record.id, mergedFund);
  }

  for (const [id, fund] of mergedMap.entries()) {
    if (errorMap.has(id)) {
      const errEntry = errorMap.get(id);
      const prevFailures = Array.isArray(fund.failureLog) ? fund.failureLog : [];
      mergedMap.set(id, {
        ...fund,
        isStale: true,
        lastError: errEntry.error,
        lastAttemptedRetrievalAt: errEntry.timestamp || attemptIso,
        failureLog: [
          ...prevFailures,
          { error: errEntry.error, timestamp: errEntry.timestamp || attemptIso },
        ].slice(-20),
      });
    }
  }

  const prevFailureHistory = Array.isArray(existingStore?.failureHistory)
    ? existingStore.failureHistory
    : [];

  return {
    lastUpdated: newResults.length > 0 ? attemptIso : existingStore?.lastUpdated || attemptIso,
    lastAttemptedAt: attemptIso,
    totalChangesDetected,
    funds: Array.from(mergedMap.values()),
    scrapeErrors: errors,
    failureHistory: [...prevFailureHistory, ...errors].slice(-100),
  };
}

/**
 * Checks whether the store or a specific record is missing, from a prior calendar day
 * in Asia/Kolkata, or older than 24h (EC-010, EC-013).
 */
export function isTimestampStale(timestamp, maxAgeMs = TWENTY_FOUR_HOURS_MS) {
  if (!timestamp) return true;
  const parsedMs = Date.parse(timestamp);
  if (Number.isNaN(parsedMs)) return true;
  if (Date.now() - parsedMs > maxAgeMs) return true;

  const recordDay = getDateKeyInTimezone(parsedMs);
  const today = getDateKeyInTimezone(new Date());
  return recordDay !== today;
}

export function isStoreStale(store, { maxAgeMs = TWENTY_FOUR_HOURS_MS, expectedCount = 5 } = {}) {
  if (!store || !Array.isArray(store.funds) || store.funds.length < expectedCount) {
    return true;
  }
  if (isTimestampStale(store.lastUpdated, maxAgeMs)) {
    return true;
  }
  return store.funds.some((fund) => isTimestampStale(fund.retrievalTimestamp, maxAgeMs));
}
