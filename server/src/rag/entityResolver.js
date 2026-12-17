const COMPARISON_PATTERNS = [
  /\bcompare\b/i,
  /\bcomparison\b/i,
  /\ball\s+(the\s+)?funds?\b/i,
  /\bversus\b|\bvs\.?\b/i,
  /\bbetween\b/i,
  /\bdifference\b/i,
  /\bhighest\b|\blowest\b|\bcheapest\b|\bmost expensive\b|\btop\s+\d+\b/i,
];

const UNLOADED_AMC_BRANDS = [
  'dsp ',
  'franklin ',
  'hsbc ',
  'sundaram ',
  'edelweiss ',
  'invesco ',
  'mahindra ',
  'lic ',
  'pgim ',
  'baroda ',
  'union ',
  'whiteoak ',
];

const QUERY_STOP_WORDS = new Set([
  'what', 'which', 'who', 'where', 'when', 'how', 'why', 'is', 'are', 'was', 'the',
  'a', 'an', 'of', 'for', 'in', 'on', 'to', 'and', 'or', 'with', 'about', 'tell',
  'me', 'give', 'show', 'explain', 'compare', 'comparison', 'between', 'all', 'five',
  'fund', 'funds', 'mutual', 'direct', 'plan', 'growth', 'nav', 'aum', 'expense',
  'ratio', 'ratios', 'exit', 'load', 'manager', 'managers', 'manages', 'benchmark',
  'index', 'risk', 'riskometer', 'return', 'returns', 'historical', 'minimum',
  'investment', 'sip', 'lumpsum', 'objective', 'tax', 'taxation', 'holdings',
  'portfolio', 'date', 'size', 'please', 'can', 'you',
]);

function extractMeaningfulTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !QUERY_STOP_WORDS.has(t));
}

function scoreFundMatch(qLower, queryTokens, fund) {
  let score = 0;
  const aliases = [fund.name.toLowerCase(), ...(fund.aliases || [])];

  for (const alias of aliases) {
    if (alias.length >= 4 && qLower.includes(alias)) {
      score = Math.max(score, 20 + alias.length);
    }
  }

  const fundTokens = new Set(extractMeaningfulTokens(`${fund.name} ${(fund.aliases || []).join(' ')}`));
  let tokenOverlap = 0;
  for (const qt of queryTokens) {
    if (fundTokens.has(qt)) {
      tokenOverlap += 1;
    }
  }

  if (tokenOverlap > 0) {
    score = Math.max(score, tokenOverlap * 5);
  }

  // Boost if query tokens are a strong subset of fund tokens
  if (queryTokens.length >= 2 && tokenOverlap === queryTokens.length) {
    score += 15;
  }

  return score;
}

/**
 * Dynamically resolves which of the loaded Groww funds a user query targets.
 */
export function resolveFundEntities(question, loadedFunds = []) {
  const q = String(question || '').trim();
  const qLower = q.toLowerCase();

  if (UNLOADED_AMC_BRANDS.some((brand) => qLower.includes(brand))) {
    return {
      status: 'out_of_scope',
      reason: 'external_fund',
      fundIds: [],
      isComparison: false,
    };
  }

  const queryTokens = extractMeaningfulTokens(q);
  const isComparison = COMPARISON_PATTERNS.some((re) => re.test(q));

  const scored = loadedFunds
    .map((fund) => ({
      fund,
      score: scoreFundMatch(qLower, queryTokens, fund),
    }))
    .filter((item) => item.score >= 5)
    .sort((a, b) => b.score - a.score);

  if (isComparison) {
    const topScore = scored[0]?.score || 0;
    const threshold = Math.max(15, topScore - 8);
    const strongMatches = scored.filter((s) => s.score >= threshold).map((s) => s.fund.id);
    const targetIds = strongMatches.length >= 2 ? strongMatches : loadedFunds.map((f) => f.id);
    return {
      status: 'resolved',
      fundIds: targetIds,
      isComparison: true,
    };
  }

  if (scored.length > 0) {
    const topScore = scored[0].score;
    const topMatches = scored.filter((s) => s.score >= Math.max(5, topScore - 2));

    // If user only gave a broad AMC name (e.g. "HDFC fund") matching 4+ schemes, ask to clarify
    if (queryTokens.length === 1 && topMatches.length > 3) {
      return {
        status: 'ambiguous',
        fundIds: [],
        isComparison: false,
      };
    }

    const bestMatches = topMatches.slice(0, 3).map((s) => s.fund.id);

    if (bestMatches.length > 0) {
      return {
        status: 'resolved',
        fundIds: bestMatches,
        isComparison: bestMatches.length > 1,
      };
    }
  }

  // If user named specific fund/AMC tokens that didn't match any loaded fund -> out_of_scope
  if (queryTokens.length >= 2 && /\bfund\b|\bscheme\b|\bnav\b|\bexpense\b|\bexit load\b/i.test(q)) {
    return {
      status: 'out_of_scope',
      reason: 'external_fund',
      fundIds: [],
      isComparison: false,
    };
  }

  // Generic mutual fund question without specifying a fund
  if (/\bfund\b|\bnav\b|\bexpense\b|\bexit load\b|\bmanager\b/i.test(q)) {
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
