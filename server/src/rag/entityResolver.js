const COMPARISON_PATTERNS = [
  /\bcompare\b/i,
  /\bcomparison\b/i,
  /\ball\s+(five|5)\b/i,
  /\bversus\b|\bvs\.?\b/i,
  /\bbetween\b/i,
  /\bdifference\b/i,
  /\bhighest\b|\blowest\b|\bcheapest\b|\bmost expensive\b/i,
];

const EXTERNAL_FUND_BRANDS = [
  'sbi ',
  'axis ',
  'icici ',
  'nippon ',
  'kotak ',
  'mirae ',
  'parag parikh',
  'ppfas',
  'quant ',
  'uti ',
  'dsp ',
  'tata ',
  'motilal ',
  'aditya birla',
  'franklin ',
  'canara ',
  'bandhan ',
  'edelweiss ',
  'hsbc ',
  'invesco ',
  'sundaram ',
  'lic ',
  'mahindra ',
];

const OTHER_HDFC_SCHEMES = [
  'balanced advantage',
  'small cap',
  'smallcap',
  'focused 30',
  'hybrid equity',
  'elss',
  'tax saver',
  'taxsaver',
  'liquid fund',
  'corporate bond',
  'banking and psu',
  'dividend yield',
  'infrastructure',
  'pharma',
  'retirement',
  'index fund',
  'nifty 50 index',
  'sensex',
];

const FUND_MATCH_RULES = [
  {
    id: 'hdfc-defence-fund-direct-growth',
    patterns: [/\bdefen[cs]e\b/i],
  },
  {
    id: 'hdfc-flexi-cap-direct-plan-growth',
    patterns: [/\bflexi[\s-]?cap\b/i, /\bhdfc\s+equity\b/i, /\bequity\s+fund\b/i],
  },
  {
    id: 'hdfc-mid-cap-fund-direct-growth',
    patterns: [/\bmid[\s-]?cap\b/i],
  },
  {
    id: 'hdfc-short-term-fund-direct-plan-growth',
    patterns: [/\bshort[\s-]?term\b/i],
  },
  {
    id: 'hdfc-large-cap-fund-direct-growth',
    patterns: [/\blarge[\s-]?cap\b/i, /\btop\s*100\b/i],
  },
];

/**
 * Resolves which of the 5 loaded funds a user query targets.
 * Detects out-of-scope fund names (EC-028), comparisons (EC-017), and ambiguity (EC-016).
 */
export function resolveFundEntities(question, loadedFunds = []) {
  const q = String(question || '').trim();
  const qLower = q.toLowerCase();

  for (const brand of EXTERNAL_FUND_BRANDS) {
    if (qLower.includes(brand)) {
      return {
        status: 'out_of_scope',
        reason: 'external_fund',
        fundIds: [],
        isComparison: false,
      };
    }
  }

  for (const scheme of OTHER_HDFC_SCHEMES) {
    if (qLower.includes(scheme)) {
      return {
        status: 'out_of_scope',
        reason: 'external_fund',
        fundIds: [],
        isComparison: false,
      };
    }
  }

  const matchedIds = [];
  for (const rule of FUND_MATCH_RULES) {
    if (rule.patterns.some((re) => re.test(q))) {
      matchedIds.push(rule.id);
    }
  }

  const isComparison = COMPARISON_PATTERNS.some((re) => re.test(q));
  const allLoadedIds = loadedFunds.map((f) => f.id);

  if (isComparison) {
    // If user named 2+ specific funds, compare those; otherwise compare all 5
    const targetIds = matchedIds.length >= 2 ? matchedIds : allLoadedIds;
    return {
      status: 'resolved',
      fundIds: targetIds,
      isComparison: true,
    };
  }

  if (matchedIds.length >= 1) {
    return {
      status: 'resolved',
      fundIds: matchedIds,
      isComparison: matchedIds.length > 1,
    };
  }

  // Generic mention of "hdfc" or "mutual fund" without specifying which of the 5 (EC-016)
  if (/\bhdfc\b|\bfund\b|\bnav\b|\bexpense\b|\bexit load\b|\bmanager\b/i.test(q)) {
    return {
      status: 'ambiguous',
      fundIds: [],
      isComparison: false,
    };
  }

  return {
    status: 'unresolved',
    fundIds: [],
    isComparison: false,
  };
}
