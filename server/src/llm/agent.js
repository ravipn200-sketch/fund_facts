import Groq from 'groq-sdk';
import { ENV } from '../config/env.js';
import { isTimestampStale, loadStore, mergeFundRecords, saveStore } from '../data/store.js';
import { scrapeSingleFund } from '../scraper/growwScraper.js';
import { getSchedulerStatus } from '../scraper/scheduler.js';
import { loadAllowedFundUrls } from '../scraper/urlLoader.js';
import { MANDATORY_DISCLAIMER, runPreGuardrails } from './guardrails.js';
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

function parsePercentNumber(val) {
  if (val === null || val === undefined) return null;
  const num = Number.parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) ? num : null;
}

function matchFundByQuery(funds, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];

  const exactUrl = funds.find((f) => f.sourceUrl?.toLowerCase() === q);
  if (exactUrl) return [exactUrl];

  const exactId = funds.find((f) => f.id.toLowerCase() === q);
  if (exactId) return [exactId];

  const tokens = q
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  return funds
    .map((fund) => {
      const aliases = [fund.name, ...(fund.aliases || []), fund.category || '']
        .join(' ')
        .toLowerCase();
      let score = 0;
      if (fund.name.toLowerCase().includes(q)) score += 25;
      for (const alias of fund.aliases || []) {
        if (alias.length >= 3 && (q.includes(alias) || alias.includes(q))) {
          score = Math.max(score, 15 + alias.length);
        }
      }
      for (const t of tokens) {
        if (aliases.includes(t)) score += 4;
      }
      return { fund, score };
    })
    .filter((item) => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.fund);
}

const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_project_overview',
      description:
        'Get FundFacts project architecture, features, API endpoints, database statistics (total funds, categories, lastUpdated, stale count), and scheduler status. Use for questions about how the project works, data freshness, or overall stats.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_funds_database',
      description:
        'Search, filter, and sort mutual funds stored in the FundFacts database (funds_data.json). Use for listing funds, finding top/bottom funds by return, AUM, expense ratio, NAV, or filtering by category/riskometer.',
      parameters: {
        type: 'object',
        properties: {
          search: {
            type: 'string',
            description: 'Optional keyword to match fund name, alias, or category.',
          },
          category: {
            type: 'string',
            description: 'Optional category filter (e.g., Small Cap, Large Cap, Flexi Cap, Thematic).',
          },
          riskometer: {
            type: 'string',
            description: 'Optional riskometer filter (e.g., Very High, High, Moderate).',
          },
          maxExpenseRatio: {
            type: 'number',
            description: 'Optional maximum expense ratio percentage (e.g., 0.5).',
          },
          sortBy: {
            type: 'string',
            enum: ['navNumeric', 'aumNumericCr', 'expenseRatioNumeric', 'return1Y', 'return3Y', 'return5Y', 'sinceLaunch'],
            description: 'Optional metric to sort by.',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            description: 'Sort direction (default desc).',
          },
          limit: {
            type: 'number',
            description: 'Maximum number of funds to return (default 10, max 35).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_fund_details',
      description:
        'Fetch full detailed records for specific mutual fund(s) from the database, including NAV, expense ratio, exit load, fund manager, benchmark, returns, minimum SIP/lumpsum, investment objective, tax info, major holdings, recent changeLog, and Groww sourceUrl.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Fund name, alias, ID, or Groww URL to look up.',
          },
          fundIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional list of exact fund IDs to retrieve (up to 5).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_holdings_and_sectors',
      description:
        'Search across all funds in the database for specific portfolio holdings (companies/stocks) or sectors.',
      parameters: {
        type: 'object',
        properties: {
          company: {
            type: 'string',
            description: 'Company or stock name to search for in majorHoldings (e.g., "HDFC Bank", "Bharat Electronics").',
          },
          sector: {
            type: 'string',
            description: 'Sector name to search for (e.g., "Financial", "Technology", "Industrials").',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_database_links',
      description:
        'List the Groww sourceUrl links stored in the project database (funds_data.json / data/funds_url.txt).',
      parameters: {
        type: 'object',
        properties: {
          search: {
            type: 'string',
            description: 'Optional filter by fund name or URL keyword.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fetch_live_fund_link',
      description:
        'Fetch fresh, live data directly from a fund’s Groww sourceUrl link in the database. Use when the user asks to check/fetch/refresh live information from the link in the database, or when database data is stale or missing.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Fund ID, fund name, or exact Groww sourceUrl from the database.',
          },
        },
        required: ['query'],
      },
    },
  },
];

const TOOL_LABELS = {
  get_project_overview: 'Project & DB Overview',
  query_funds_database: 'Queried Fund Database',
  get_fund_details: 'Read Fund Details',
  search_holdings_and_sectors: 'Searched Holdings & Sectors',
  list_database_links: 'Listed Database Links',
  fetch_live_fund_link: 'Fetched Live Groww Link',
};

const SYSTEM_PROMPT = `You are the interactive FundFacts Project Agent.
You answer ALL factual questions related to the FundFacts project, its mutual fund database, and the Groww mutual fund links stored in the database.

CAPABILITIES & TOOLS:
- Always use your tools to look up real data from the database or fetch live data from the Groww links in the database. Never guess or fabricate numbers, dates, URLs, or fund facts.
- If the user asks about the FundFacts project itself (architecture, how it works, data sources, total funds, freshness, endpoints), call \`get_project_overview\`.
- If the user asks about specific funds, comparisons, rankings, filtering, or holdings, call \`query_funds_database\`, \`get_fund_details\`, or \`search_holdings_and_sectors\`.
- If the user asks to fetch/check/use information from the links in the database (or if data is stale/missing and live verification is helpful), call \`fetch_live_fund_link\`.
- Never invent or extrapolate numbers. If a field is missing even after checking the database and link, say "Not available on the fund page."
- Never give investment advice (buy/sell/hold recommendations) or predict future NAV/returns.
- Use clear, beginner-friendly Markdown formatting (bullet points, bold labels, and comparison tables when comparing multiple funds).
- Keep answers concise, accurate, and grounded strictly in tool outputs.`;

/**
 * Checks pre-guardrails while allowing Groww URLs that exist in the project's database.
 */
export async function runAgentPreGuardrails(rawQuestion, getStore = () => loadStore()) {
  const preCheck = runPreGuardrails(rawQuestion);
  if (preCheck.allowed || preCheck.reason !== 'external_url') {
    return preCheck;
  }

  const urlsInQuestion = String(rawQuestion).match(/https?:\/\/[^\s]+/gi) || [];
  const store = await getStore();
  const dbUrls = new Set((store?.funds || []).map((f) => f.sourceUrl?.toLowerCase()).filter(Boolean));

  try {
    const allowedList = await loadAllowedFundUrls();
    for (const item of allowedList) {
      dbUrls.add(item.sourceUrl.toLowerCase());
    }
  } catch {
    // Ignore if url file is unavailable in isolated test environments
  }

  const allAllowed =
    urlsInQuestion.length > 0 &&
    urlsInQuestion.every((u) => dbUrls.has(u.replace(/[),.;]+$/, '').toLowerCase()));

  if (!allAllowed) {
    return preCheck;
  }

  return {
    allowed: true,
    sanitizedQuestion: String(rawQuestion).replace(/<[^>]*>/g, '').trim(),
  };
}

function summarizeToolResult(toolName, args, result) {
  switch (toolName) {
    case 'get_project_overview':
      return `${result.database?.totalFunds ?? 0} funds indexed`;
    case 'query_funds_database':
      return `${result.matchedCount ?? 0} matching funds`;
    case 'get_fund_details':
      return `${(result.funds || []).length} fund record(s)`;
    case 'search_holdings_and_sectors':
      return `${(result.matches || []).length} fund(s) matched`;
    case 'list_database_links':
      return `${(result.links || []).length} source link(s)`;
    case 'fetch_live_fund_link':
      return result.ok ? `Live updated: ${result.fund?.name}` : `Fallback to DB (${result.error})`;
    default:
      return args?.query || 'Completed';
  }
}

function buildSuggestedFollowUps(citedFunds, toolsUsed) {
  if (citedFunds.length === 1) {
    const name = citedFunds[0].name;
    const usedLive = toolsUsed.some((t) => t.tool === 'fetch_live_fund_link');
    const suggestions = [
      `What are the major portfolio holdings of ${name}?`,
      `What is the exit load and minimum SIP for ${name}?`,
    ];
    if (!usedLive) {
      suggestions.push(`Fetch live data from the ${name} Groww link.`);
    }
    return suggestions.slice(0, 3);
  }

  if (citedFunds.length > 1) {
    return [
      'Compare their 1Y and 3Y historical returns.',
      'Which of these has the lowest expense ratio?',
      'Which of these has the largest AUM?',
    ];
  }

  return [
    'Which fund has the highest 1Y return in the database?',
    'List all Small Cap funds and their expense ratios.',
    'How does the FundFacts scraper and database sync work?',
  ];
}

export async function runProjectAgent({
  question,
  history = [],
  language = 'en-IN',
  getStore = () => loadStore(),
  saveStoreFn = saveStore,
  scrapeFn = scrapeSingleFund,
  retriever = null,
  groqClient = null,
} = {}) {
  const client = groqClient || getGroqClient();
  const resolvedLang = resolveLanguage(language);
  const citedFundMap = new Map();
  const liveFetchedIds = new Set();
  const toolsUsed = [];

  async function executeTool(name, rawArgs = {}) {
    const store = await getStore();
    const funds = store?.funds || [];

    if (name === 'get_project_overview') {
      const categories = {};
      let staleCount = 0;
      for (const f of funds) {
        const cat = f.category || 'Uncategorized';
        categories[cat] = (categories[cat] || 0) + 1;
        if (f.isStale || isTimestampStale(f.retrievalTimestamp)) {
          staleCount += 1;
        }
      }

      let configuredUrlsCount = funds.length;
      try {
        const urlList = await loadAllowedFundUrls();
        configuredUrlsCount = urlList.length;
      } catch {
        // Fallback to funds.length
      }

      return {
        project: {
          name: 'FundFacts',
          description:
            'Source-Based Mutual Fund Information Chatbot & Analytics Dashboard grounded strictly in verified Groww mutual fund pages.',
          architecture: {
            frontend: 'React 19, Vite, Tailwind CSS, Framer Motion (Dashboard Analytics, Funds Explorer, FactBot Studio, Compare Panel)',
            backend: 'Node.js, Express, Groq LLM Agent & Hybrid RAG Retriever (ChromaDB with in-memory TF-IDF fallback)',
            scraper: 'Groww __NEXT_DATA__ scraper (cheerio + axios) with parameter-level change detection and historical preservation',
            databaseFile: 'server/storage/funds_data.json',
            linksSourceFile: 'data/funds_url.txt',
          },
          apiEndpoints: [
            'GET /api/health',
            'GET /api/funds',
            'GET /api/funds/:id',
            'GET /api/compare?funds=id1,id2',
            'POST /api/chat',
            'POST /api/agent',
          ],
        },
        database: {
          totalFunds: funds.length,
          configuredUrlsCount,
          lastUpdated: store?.lastUpdated || null,
          lastAttemptedAt: store?.lastAttemptedAt || null,
          totalChangesDetected: store?.totalChangesDetected || 0,
          staleFundsCount: staleCount,
          categories,
          scheduler: getSchedulerStatus(),
        },
      };
    }

    if (name === 'query_funds_database') {
      let filtered = [...funds];

      if (rawArgs.search) {
        const matched = matchFundByQuery(filtered, rawArgs.search);
        if (matched.length > 0) {
          filtered = matched;
        } else {
          const s = rawArgs.search.toLowerCase();
          filtered = filtered.filter(
            (f) =>
              f.name.toLowerCase().includes(s) ||
              (f.category || '').toLowerCase().includes(s) ||
              (f.fundManager || '').toLowerCase().includes(s)
          );
        }
      }

      if (rawArgs.category) {
        const cat = rawArgs.category.toLowerCase();
        filtered = filtered.filter((f) => (f.category || '').toLowerCase().includes(cat));
      }

      if (rawArgs.riskometer) {
        const risk = rawArgs.riskometer.toLowerCase();
        filtered = filtered.filter((f) => (f.riskometer || '').toLowerCase().includes(risk));
      }

      if (typeof rawArgs.maxExpenseRatio === 'number') {
        filtered = filtered.filter(
          (f) => typeof f.expenseRatioNumeric === 'number' && f.expenseRatioNumeric <= rawArgs.maxExpenseRatio
        );
      }

      const sortBy = rawArgs.sortBy;
      const sortOrder = rawArgs.sortOrder === 'asc' ? 1 : -1;
      if (sortBy) {
        filtered.sort((a, b) => {
          const getVal = (fund) => {
            if (sortBy === 'return1Y') return parsePercentNumber(fund.historicalReturns?.['1Y']);
            if (sortBy === 'return3Y') return parsePercentNumber(fund.historicalReturns?.['3Y']);
            if (sortBy === 'return5Y') return parsePercentNumber(fund.historicalReturns?.['5Y']);
            if (sortBy === 'sinceLaunch') return parsePercentNumber(fund.historicalReturns?.sinceLaunch);
            return typeof fund[sortBy] === 'number' ? fund[sortBy] : null;
          };
          const va = getVal(a);
          const vb = getVal(b);
          if (va === null && vb === null) return 0;
          if (va === null) return 1;
          if (vb === null) return -1;
          return (va - vb) * sortOrder;
        });
      }

      const limit = Math.min(35, Math.max(1, Number(rawArgs.limit) || 10));
      const results = filtered.slice(0, limit);
      for (const f of results) {
        citedFundMap.set(f.id, f);
      }

      return {
        matchedCount: filtered.length,
        returnedCount: results.length,
        funds: results.map((f) => ({
          id: f.id,
          name: f.name,
          category: f.category,
          nav: f.nav,
          navDate: f.navDate,
          aum: f.aum,
          expenseRatio: f.expenseRatio,
          exitLoad: f.exitLoad,
          riskometer: f.riskometer,
          fundManager: f.fundManager,
          historicalReturns: f.historicalReturns,
          sourceUrl: f.sourceUrl,
          retrievalTimestamp: f.retrievalTimestamp,
          isStale: Boolean(f.isStale) || isTimestampStale(f.retrievalTimestamp),
        })),
      };
    }

    if (name === 'get_fund_details') {
      let matched = [];
      if (Array.isArray(rawArgs.fundIds) && rawArgs.fundIds.length > 0) {
        const idSet = new Set(rawArgs.fundIds);
        matched = funds.filter((f) => idSet.has(f.id));
      } else if (rawArgs.query) {
        matched = matchFundByQuery(funds, rawArgs.query).slice(0, 5);
      }

      for (const f of matched) {
        citedFundMap.set(f.id, f);
      }

      return {
        funds: matched.map((f) => ({
          id: f.id,
          name: f.name,
          category: f.category,
          sourceUrl: f.sourceUrl,
          retrievalTimestamp: f.retrievalTimestamp,
          isStale: Boolean(f.isStale) || isTimestampStale(f.retrievalTimestamp),
          nav: f.nav,
          dailyNavChange: f.dailyNavChange || null,
          navDate: f.navDate,
          aum: f.aum,
          expenseRatio: f.expenseRatio,
          exitLoad: f.exitLoad,
          fundManager: f.fundManager,
          benchmarkIndex: f.benchmarkIndex,
          riskometer: f.riskometer,
          historicalReturns: f.historicalReturns,
          minimumInvestment: f.minimumInvestment,
          investmentObjective: f.investmentObjective,
          taxInformation: f.taxInformation,
          holdingsDate: f.holdingsDate || null,
          majorHoldings: f.majorHoldings || [],
          otherDetails: f.otherDetails || null,
          recentChanges: Array.isArray(f.changeLog) ? f.changeLog.slice(-5) : [],
        })),
      };
    }

    if (name === 'search_holdings_and_sectors') {
      const companyQ = String(rawArgs.company || '').trim().toLowerCase();
      const sectorQ = String(rawArgs.sector || '').trim().toLowerCase();
      const matches = [];

      for (const fund of funds) {
        const matchedHoldings = (fund.majorHoldings || []).filter((h) => {
          const cMatch = companyQ ? (h.company || '').toLowerCase().includes(companyQ) : true;
          const sMatch = sectorQ ? (h.sector || '').toLowerCase().includes(sectorQ) : true;
          return cMatch && sMatch;
        });

        if (matchedHoldings.length > 0) {
          citedFundMap.set(fund.id, fund);
          matches.push({
            id: fund.id,
            name: fund.name,
            category: fund.category,
            sourceUrl: fund.sourceUrl,
            holdingsDate: fund.holdingsDate || null,
            matchedHoldings,
          });
        }
      }

      return { matches: matches.slice(0, 15) };
    }

    if (name === 'list_database_links') {
      const s = String(rawArgs.search || '').trim().toLowerCase();
      const filtered = s
        ? funds.filter(
            (f) =>
              f.name.toLowerCase().includes(s) ||
              (f.sourceUrl || '').toLowerCase().includes(s) ||
              (f.category || '').toLowerCase().includes(s)
          )
        : funds;

      return {
        totalLinks: filtered.length,
        links: filtered.map((f) => ({
          id: f.id,
          name: f.name,
          category: f.category,
          sourceUrl: f.sourceUrl,
        })),
      };
    }

    if (name === 'fetch_live_fund_link') {
      const matched = matchFundByQuery(funds, rawArgs.query);
      const target = matched[0];
      if (!target) {
        return {
          ok: false,
          error: `No matching fund link found in the database for "${rawArgs.query}".`,
        };
      }

      try {
        const fresh = await scrapeFn({
          id: target.id,
          name: target.name,
          category: target.category,
          aliases: target.aliases || [],
          sourceUrl: target.sourceUrl,
        });

        const updatedStore = mergeFundRecords(store, [fresh], []);
        await saveStoreFn(updatedStore);
        if (retriever?.updateFromStore) {
          await retriever.updateFromStore(updatedStore);
        }

        const updatedFund = updatedStore.funds.find((f) => f.id === target.id) || fresh;
        citedFundMap.set(updatedFund.id, updatedFund);
        liveFetchedIds.add(updatedFund.id);

        return {
          ok: true,
          liveFetched: true,
          fund: {
            id: updatedFund.id,
            name: updatedFund.name,
            category: updatedFund.category,
            sourceUrl: updatedFund.sourceUrl,
            retrievalTimestamp: updatedFund.retrievalTimestamp,
            nav: updatedFund.nav,
            dailyNavChange: updatedFund.dailyNavChange,
            navDate: updatedFund.navDate,
            aum: updatedFund.aum,
            expenseRatio: updatedFund.expenseRatio,
            exitLoad: updatedFund.exitLoad,
            fundManager: updatedFund.fundManager,
            benchmarkIndex: updatedFund.benchmarkIndex,
            riskometer: updatedFund.riskometer,
            historicalReturns: updatedFund.historicalReturns,
            minimumInvestment: updatedFund.minimumInvestment,
            investmentObjective: updatedFund.investmentObjective,
            taxInformation: updatedFund.taxInformation,
            majorHoldings: updatedFund.majorHoldings,
          },
        };
      } catch (err) {
        citedFundMap.set(target.id, target);
        return {
          ok: false,
          error: err.message || 'Live fetch failed',
          cachedFund: {
            id: target.id,
            name: target.name,
            sourceUrl: target.sourceUrl,
            retrievalTimestamp: target.retrievalTimestamp,
            nav: target.nav,
            navDate: target.navDate,
            aum: target.aum,
            expenseRatio: target.expenseRatio,
            exitLoad: target.exitLoad,
            fundManager: target.fundManager,
            historicalReturns: target.historicalReturns,
          },
        };
      }
    }

    return { error: `Unknown tool: ${name}` };
  }

  const sanitizedHistory = Array.isArray(history)
    ? history
        .slice(-10)
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }))
    : [];

  const systemPromptWithLang = `${SYSTEM_PROMPT}\n\n${buildLanguageInstruction(resolvedLang.code)}`;

  const messages = [
    { role: 'system', content: systemPromptWithLang },
    ...sanitizedHistory,
    { role: 'user', content: question },
  ];

  let finalAnswer = '';
  const maxIterations = 5;

  try {
    for (let step = 0; step < maxIterations; step += 1) {
      const completion = await client.chat.completions.create({
        model: ENV.GROQ_MODEL,
        temperature: 0.1,
        max_tokens: 1200,
        messages,
        tools: AGENT_TOOLS,
        tool_choice: 'auto',
      });

      const choice = completion.choices?.[0];
      const msg = choice?.message;
      if (!msg) break;

      const toolCalls = msg.tool_calls || [];
      if (toolCalls.length === 0) {
        finalAnswer = (msg.content || '').trim();
        break;
      }

      messages.push({
        role: 'assistant',
        content: msg.content || '',
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        const toolName = tc.function?.name;
        let parsedArgs = {};
        try {
          parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }

        const result = await executeTool(toolName, parsedArgs);
        toolsUsed.push({
          tool: toolName,
          label: TOOL_LABELS[toolName] || toolName,
          summary: summarizeToolResult(toolName, parsedArgs, result),
        });

        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(result),
        });
      }
    }
  } catch (err) {
    if (err.status === 429) {
      const rateErr = new Error('Groq API rate limit reached. Please try again in a few moments.');
      rateErr.statusCode = 429;
      throw rateErr;
    }
    const apiErr = new Error(`Agent failed to process your request: ${err.message}`);
    apiErr.statusCode = err.statusCode || 502;
    throw apiErr;
  }

  if (!finalAnswer) {
    finalAnswer = 'I could not find enough information in the project database to answer that.';
  }

  const citedFunds = Array.from(citedFundMap.values());
  const fundCitations = citedFunds.map((f) => {
    const liveFetched = liveFetchedIds.has(f.id);
    const stale = !liveFetched && (Boolean(f.isStale) || isTimestampStale(f.retrievalTimestamp));
    return {
      id: f.id,
      name: f.name,
      sourceUrl: f.sourceUrl,
      retrievalDate: f.retrievalTimestamp || null,
      dataDate: f.navDate || null,
      isStale: stale,
      liveFetched,
    };
  });

  const hasStaleData = fundCitations.some((c) => c.isStale || !c.retrievalDate);
  const freshnessNotice = hasStaleData
    ? 'Note: Some fund data from the cached database may be from a prior day. Ask me to fetch live data from the Groww link if you want an immediate refresh.'
    : null;

  return {
    status: 'answered',
    language: resolvedLang.code,
    funds: fundCitations,
    answer: finalAnswer,
    toolsUsed,
    suggestedFollowUps: buildSuggestedFollowUps(citedFunds, toolsUsed),
    freshnessNotice,
    disclaimer: MANDATORY_DISCLAIMER,
  };
}
