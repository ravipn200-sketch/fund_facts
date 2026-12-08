import fs from 'node:fs/promises';
import { ENV } from '../config/env.js';

/**
 * Canonical metadata for the 5 strictly allowed Groww mutual fund URLs.
 * Note: hdfc-equity-fund-direct-growth resolves to HDFC Flexi Cap Direct Plan Growth on Groww.
 */
const ALLOWED_FUND_META = {
  'https://groww.in/mutual-funds/hdfc-defence-fund-direct-growth': {
    id: 'hdfc-defence-fund-direct-growth',
    name: 'HDFC Defence Fund Direct Growth',
    category: 'Thematic Equity',
    aliases: ['hdfc defence', 'defence fund', 'hdfc defense', 'defense fund'],
  },
  'https://groww.in/mutual-funds/hdfc-equity-fund-direct-growth': {
    id: 'hdfc-flexi-cap-direct-plan-growth',
    name: 'HDFC Flexi Cap Direct Plan Growth',
    category: 'Flexi Cap Equity',
    aliases: [
      'hdfc flexi cap',
      'flexi cap',
      'flexi cap fund',
      'hdfc equity fund',
      'hdfc flexi cap direct plan growth',
    ],
  },
  'https://groww.in/mutual-funds/hdfc-mid-cap-fund-direct-growth': {
    id: 'hdfc-mid-cap-fund-direct-growth',
    name: 'HDFC Mid Cap Fund Direct Growth',
    category: 'Mid Cap Equity',
    aliases: ['hdfc mid cap', 'hdfc midcap', 'mid cap fund', 'midcap fund'],
  },
  'https://groww.in/mutual-funds/hdfc-short-term-fund-direct-plan-growth': {
    id: 'hdfc-short-term-fund-direct-plan-growth',
    name: 'HDFC Short Term Fund Direct Plan Growth',
    category: 'Short-Term Debt',
    aliases: ['hdfc short term', 'short term fund', 'short term debt'],
  },
  'https://groww.in/mutual-funds/hdfc-large-cap-fund-direct-growth': {
    id: 'hdfc-large-cap-fund-direct-growth',
    name: 'HDFC Large Cap Fund Direct Growth',
    category: 'Large Cap Equity',
    aliases: ['hdfc large cap', 'large cap fund', 'hdfc top 100'],
  },
};

/**
 * Reads and validates the 5 predefined Groww URLs from data/funds_url.txt.
 * Enforces the strict 5-URL allowlist (EC-001, EC-002).
 */
export async function loadAllowedFundUrls(filePath = ENV.FUNDS_URL_FILE) {
  let raw;
  try {
    raw = await fs.readFile(filePath, 'utf-8');
  } catch (err) {
    throw new Error(`Unable to read funds URL file at ${filePath}: ${err.message}`);
  }

  const urls = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (urls.length === 0) {
    throw new Error(`No URLs found in ${filePath}`);
  }

  const validated = [];
  for (const url of urls) {
    const meta = ALLOWED_FUND_META[url];
    if (!meta) {
      throw new Error(`Unauthorized or unrecognized URL in ${filePath}: ${url}`);
    }
    validated.push({ sourceUrl: url, ...meta });
  }

  if (validated.length !== 5) {
    throw new Error(
      `Expected exactly 5 approved Groww URLs in ${filePath}, found ${validated.length}`
    );
  }

  return validated;
}
