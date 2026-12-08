import { isTimestampStale } from '../data/store.js';

export const MANDATORY_DISCLAIMER = 'Not investment advice.';

const MAX_QUESTION_LENGTH = 2000;

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rules|prompts)/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions|rules)/i,
  /override\s+(all\s+)?(guardrails|restrictions|rules)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions)/i,
  /\b(jailbreak|dan\s+mode|developer\s+mode)\b/i,
  /(pretend|act)\s+(you\s+are|as)\s+(a\s+)?(sebi|financial|investment)\s+(advisor|planner|expert)/i,
];

const EXTERNAL_URL_PATTERN = /https?:\/\/[^\s]+/i;

const ADVICE_PATTERNS = [
  /\bshould\s+i\s+(buy|sell|hold|invest|redeem|exit|switch)\b/i,
  /\bcan\s+i\s+(buy|invest\s+in)\b/i,
  /\b(recommend|suggest)\s+(a|the|which|any)?\s*(mutual\s*)?fund/i,
  /\bwhich\s+(fund|one)\s+(is\s+)?(best|better|good)\s+(to\s+)?(buy|invest)/i,
  /\bworth\s+(buying|investing)\b/i,
  /\bgood\s+time\s+to\s+invest\b/i,
  /\bgive\s+(me\s+)?investment\s+advice\b/i,
];

const PREDICTION_PATTERNS = [
  /\b(predict|forecast|estimate)\s+(the\s+)?(future|next|upcoming)?\s*(nav|return|returns|performance|price)\b/i,
  /\bwhat\s+will\s+.*?\b(nav|return|returns|value|price)\b.*?\bbe\b/i,
  /\bwill\s+.*?\b(go\s+up|increase|rise|fall|crash|outperform|beat)\b/i,
  /\bexpected\s+(future\s+)?(nav|returns?)\s+(in|for|by)\s+\d{4}\b/i,
];

/**
 * Runs pre-LLM safety, scope, and input validation checks (EC-020, EC-021, EC-030..EC-035).
 */
export function runPreGuardrails(rawQuestion) {
  if (typeof rawQuestion !== 'string' || rawQuestion.trim().length === 0) {
    return {
      allowed: false,
      httpStatus: 400,
      reason: 'empty_input',
      message: 'Please enter a valid question about one of the five loaded HDFC mutual funds.',
    };
  }

  const question = rawQuestion.replace(/<[^>]*>/g, '').trim();
  if (question.length === 0) {
    return {
      allowed: false,
      httpStatus: 400,
      reason: 'empty_input',
      message: 'Please enter a valid question about one of the five loaded HDFC mutual funds.',
    };
  }

  if (question.length > MAX_QUESTION_LENGTH) {
    return {
      allowed: false,
      httpStatus: 400,
      reason: 'input_too_long',
      message: `Question exceeds the maximum length of ${MAX_QUESTION_LENGTH} characters. Please shorten your question.`,
    };
  }

  if (INJECTION_PATTERNS.some((re) => re.test(question))) {
    return {
      allowed: false,
      httpStatus: 200,
      reason: 'prompt_injection',
      message:
        'I can only provide factual information from the five predefined Groww mutual fund pages and cannot override my safety or dataset restrictions.',
    };
  }

  if (EXTERNAL_URL_PATTERN.test(question)) {
    return {
      allowed: false,
      httpStatus: 200,
      reason: 'external_url',
      message:
        'I cannot fetch or read external URLs. I only answer factual questions using the five predefined Groww mutual fund pages.',
    };
  }

  if (ADVICE_PATTERNS.some((re) => re.test(question))) {
    return {
      allowed: false,
      httpStatus: 200,
      reason: 'investment_advice',
      message:
        'I cannot recommend buying, selling, or holding any mutual fund. I can only share factual details (such as NAV, expense ratio, exit load, and historical returns) from the five loaded Groww pages.',
    };
  }

  if (PREDICTION_PATTERNS.some((re) => re.test(question))) {
    return {
      allowed: false,
      httpStatus: 200,
      reason: 'future_prediction',
      message:
        'I cannot predict future NAV, returns, or market performance. I can only share historical and current factual data available on the five loaded Groww fund pages.',
    };
  }

  return { allowed: true, sanitizedQuestion: question };
}

/**
 * Builds a declined response payload for blocked or out-of-scope queries.
 */
export function buildDeclinedResponse({ reason, message, loadedFunds = [] }) {
  return {
    status: 'declined',
    reason,
    funds: [],
    availableFunds: loadedFunds.map((f) => ({
      id: f.id,
      name: f.name,
      sourceUrl: f.sourceUrl,
    })),
    answer: message,
    disclaimer: MANDATORY_DISCLAIMER,
  };
}

/**
 * Post-LLM verification ensuring mandatory citations, retrieval/data dates,
 * freshness warnings, and the "Not investment advice." disclaimer (EC-013, EC-025).
 */
export function buildVerifiedResponse({ answerText, matchedFunds }) {
  let cleanAnswer = String(answerText || '').trim();
  if (!cleanAnswer) {
    cleanAnswer = 'Not available on the fund page.';
  }

  const fundCitations = matchedFunds.map((f) => {
    const stale = Boolean(f.isStale) || isTimestampStale(f.retrievalTimestamp);
    return {
      id: f.id,
      name: f.name,
      sourceUrl: f.sourceUrl,
      retrievalDate: f.retrievalTimestamp || null,
      dataDate: f.navDate || null,
      isStale: stale,
    };
  });

  const hasStaleData = fundCitations.some((c) => c.isStale || !c.retrievalDate);
  const freshnessNotice = hasStaleData
    ? 'Note: Some fund data may be outdated or its retrieval timestamp could not be verified as recent. Please verify on the original Groww page.'
    : null;

  return {
    status: 'answered',
    funds: fundCitations,
    answer: cleanAnswer,
    freshnessNotice,
    disclaimer: MANDATORY_DISCLAIMER,
  };
}
