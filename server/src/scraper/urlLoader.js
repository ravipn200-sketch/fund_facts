import fs from 'node:fs/promises';
import { ENV } from '../config/env.js';

/**
 * Special overrides where the Groww URL slug differs from the current scheme name.
 */
const FUND_OVERRIDES = {
  'https://groww.in/mutual-funds/hdfc-equity-fund-direct-growth': {
    id: 'hdfc-flexi-cap-direct-plan-growth',
    name: 'HDFC Flexi Cap Direct Plan Growth',
    category: 'Flexi Cap Equity',
    extraAliases: ['hdfc flexi cap', 'hdfc equity fund'],
  },
  'https://groww.in/mutual-funds/uti-equity-fund-direct-growth': {
    extraAliases: ['uti flexi cap', 'uti equity fund'],
  },
  'https://groww.in/mutual-funds/parag-parikh-long-term-value-fund-direct-growth': {
    extraAliases: ['parag parikh flexi cap', 'ppfas', 'parag parikh'],
  },
  'https://groww.in/mutual-funds/birla-sun-life-new-millennium-direct-growth': {
    extraAliases: ['aditya birla sun life digital india', 'absl digital india'],
  },
  'https://groww.in/mutual-funds/birla-sun-life-short-term-fund-direct-growth': {
    extraAliases: ['aditya birla sun life corporate bond', 'absl corporate bond'],
  },
  'https://groww.in/mutual-funds/sbi-it-fund-direct-growth': {
    extraAliases: ['sbi technology opportunities', 'sbi tech'],
  },
};

function slugToTitle(slug) {
  return slug
    .split('-')
    .map((w) => {
      if (['hdfc', 'icici', 'uti', 'sbi', 'elss', 'it', 'psu', 'nifty'].includes(w)) {
        return w.toUpperCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

function buildAliases(name, slug, extraAliases = []) {
  const cleanName = String(name || '').toLowerCase();
  const shortName = cleanName
    .replace(/\s+direct\s+plan\s+growth/g, '')
    .replace(/\s+direct\s+growth/g, '')
    .replace(/\s+fund$/g, '')
    .trim();
  const slugWords = slug
    .replace(/-direct-plan-growth$|-direct-growth$/g, '')
    .replace(/-/g, ' ')
    .trim();

  return [
    ...new Set(
      [cleanName, shortName, `${shortName} fund`, slugWords, ...extraAliases]
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 3)
    ),
  ];
}

/**
 * Reads and validates all Groww mutual fund URLs from data/funds_url.txt.
 * Supports optional descriptive label lines immediately preceding each URL.
 */
export async function loadAllowedFundUrls(filePath = ENV.FUNDS_URL_FILE) {
  let raw;
  try {
    raw = await fs.readFile(filePath, 'utf-8');
  } catch (err) {
    throw new Error(`Unable to read funds URL file at ${filePath}: ${err.message}`);
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seenUrls = new Set();
  const validated = [];
  let pendingLabel = null;

  for (const line of lines) {
    if (/^https?:\/\//i.test(line)) {
      if (!line.startsWith('https://groww.in/mutual-funds/')) {
        throw new Error(`Unauthorized non-Groww URL in ${filePath}: ${line}`);
      }
      if (seenUrls.has(line)) {
        pendingLabel = null;
        continue;
      }
      seenUrls.add(line);

      const slug = line.replace('https://groww.in/mutual-funds/', '').replace(/\/+$/, '');
      const override = FUND_OVERRIDES[line] || {};
      const id = override.id || slug;
      const name = override.name || pendingLabel || slugToTitle(slug);
      const aliases = buildAliases(name, slug, override.extraAliases || []);

      validated.push({
        sourceUrl: line,
        id,
        name,
        category: override.category || null,
        aliases,
      });
      pendingLabel = null;
    } else {
      pendingLabel = line;
    }
  }

  if (validated.length === 0) {
    throw new Error(`No Groww mutual fund URLs found in ${filePath}`);
  }

  return validated;
}
