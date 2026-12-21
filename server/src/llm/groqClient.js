import Groq from 'groq-sdk';
import { ENV } from '../config/env.js';
import { buildLanguageInstruction, resolveLanguage } from './languages.js';

let groqInstance = null;

function getGroqClient() {
  if (!ENV.GROQ_API_KEY || ENV.GROQ_API_KEY === 'your_groq_api_key_here') {
    const err = new Error('GROQ_API_KEY is not configured in .env');
    err.statusCode = 503;
    throw err;
  }
  if (!groqInstance) {
    groqInstance = new Groq({ apiKey: ENV.GROQ_API_KEY });
  }
  return groqInstance;
}

const SYSTEM_PROMPT = `You are FundFacts, a factual mutual fund information assistant for beginners.

STRICT RULES:
1. Answer ONLY using the provided CONTEXT from the loaded Groww mutual fund pages.
2. Never invent, estimate, or extrapolate any numbers, dates, managers, or facts.
3. Never treat missing information as zero. If the requested information is missing or says "Not available on the fund page." in the context, respond with: "Not available on the fund page."
4. Use simple, beginner-friendly language and explain financial terms briefly when helpful.
5. Never recommend buying, selling, or holding any mutual fund. Never predict future returns or NAV.
6. For comparisons, compare only the funds and metrics present in the context; if a metric is missing for a fund, state "Not available on the fund page." for that fund.
7. Keep answers concise, clear, and well-structured.`;

/**
 * Generates a grounded natural-language answer using Groq's free-tier model.
 */
export async function generateGroundedAnswer({ question, chunks, language = 'en-IN' }) {
  const client = getGroqClient();
  const resolvedLang = resolveLanguage(language);

  const contextBlock = chunks
    .map(
      (chunk, idx) =>
        `[Source ${idx + 1}: ${chunk.fundName} | URL: ${chunk.sourceUrl} | Retrieved: ${
          chunk.retrievalTimestamp
        } | Data Date: ${chunk.dataDate || 'N/A'}]\n${chunk.text}`
    )
    .join('\n\n---\n\n');

  const userPrompt = `CONTEXT:\n${contextBlock}\n\nQUESTION: ${question}\n\nProvide a clear, factual answer based strictly on the CONTEXT above.`;

  try {
    const completion = await client.chat.completions.create({
      model: ENV.GROQ_MODEL,
      temperature: 0.1,
      max_tokens: 1000,
      messages: [
        {
          role: 'system',
          content: `${SYSTEM_PROMPT}\n\n${buildLanguageInstruction(resolvedLang.code)}`,
        },
        { role: 'user', content: userPrompt },
      ],
    });

    return completion.choices?.[0]?.message?.content?.trim() || 'Not available on the fund page.';
  } catch (err) {
    if (err.status === 429) {
      const rateErr = new Error('Groq API rate limit reached. Please try again in a few moments.');
      rateErr.statusCode = 429;
      throw rateErr;
    }
    const apiErr = new Error(`Unable to generate answer right now: ${err.message}`);
    apiErr.statusCode = err.statusCode || 502;
    throw apiErr;
  }
}
