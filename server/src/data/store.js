import fs from 'node:fs/promises';
import path from 'node:path';
import { ENV } from '../config/env.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Reads and validates the persisted funds_data.json store.
 * Returns null if the file does not exist or is invalid.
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
 * Merges newly scraped fund records with any existing records so partial scrape
 * failures preserve the last known valid data and mark it stale (EC-006).
 */
export function mergeFundRecords(existingStore, newResults, errors) {
  const existingMap = new Map(
    (existingStore?.funds || []).map((fund) => [fund.id, fund])
  );
  const errorMap = new Map(errors.map((e) => [e.id, e.error]));

  const mergedMap = new Map(existingMap);
  for (const record of newResults) {
    mergedMap.set(record.id, { ...record, isStale: false });
  }

  for (const [id, fund] of mergedMap.entries()) {
    if (errorMap.has(id)) {
      mergedMap.set(id, {
        ...fund,
        isStale: true,
        lastError: errorMap.get(id),
      });
    }
  }

  return {
    lastUpdated: new Date().toISOString(),
    funds: Array.from(mergedMap.values()),
    scrapeErrors: errors,
  };
}

/**
 * Checks whether the store or a specific record is missing or older than 24h (EC-010, EC-013).
 */
export function isTimestampStale(timestamp, maxAgeMs = TWENTY_FOUR_HOURS_MS) {
  if (!timestamp) return true;
  const parsedMs = Date.parse(timestamp);
  if (Number.isNaN(parsedMs)) return true;
  return Date.now() - parsedMs > maxAgeMs;
}

export function isStoreStale(store, maxAgeMs = TWENTY_FOUR_HOURS_MS) {
  if (!store || !Array.isArray(store.funds) || store.funds.length < 5) {
    return true;
  }
  if (isTimestampStale(store.lastUpdated, maxAgeMs)) {
    return true;
  }
  return store.funds.some((fund) => isTimestampStale(fund.retrievalTimestamp, maxAgeMs));
}
