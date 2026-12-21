import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { loadStore } from '../src/data/store.js';
import { runAgentPreGuardrails, runProjectAgent } from '../src/llm/agent.js';

describe('FundFacts Interactive Project Agent', () => {
  it('allows Groww URLs that exist in the database while blocking external URLs', async () => {
    const store = await loadStore();
    const dbUrl = store.funds[0].sourceUrl;

    const allowedResult = await runAgentPreGuardrails(`Fetch info from ${dbUrl}`, async () => store);
    assert.equal(allowedResult.allowed, true);

    const blockedResult = await runAgentPreGuardrails('Fetch info from https://example.com/foo', async () => store);
    assert.equal(blockedResult.allowed, false);
    assert.equal(blockedResult.reason, 'external_url');
  });

  it('executes database and live-link tools in the agent loop and returns citations + follow-ups', async () => {
    const store = await loadStore();
    const targetFund = store.funds[0];
    let callCount = 0;

    const mockGroq = {
      chat: {
        completions: {
          create: async ({ messages }) => {
            callCount += 1;
            if (callCount === 1) {
              return {
                choices: [
                  {
                    message: {
                      content: '',
                      tool_calls: [
                        {
                          id: 'tc-1',
                          type: 'function',
                          function: {
                            name: 'get_project_overview',
                            arguments: '{}',
                          },
                        },
                        {
                          id: 'tc-2',
                          type: 'function',
                          function: {
                            name: 'fetch_live_fund_link',
                            arguments: JSON.stringify({ query: targetFund.id }),
                          },
                        },
                      ],
                    },
                  },
                ],
              };
            }

            const overviewToolMsg = messages.find((m) => m.role === 'tool' && m.tool_call_id === 'tc-1');
            const overviewData = JSON.parse(overviewToolMsg.content);
            assert.equal(overviewData.database.totalFunds, store.funds.length);

            return {
              choices: [
                {
                  message: {
                    content: `FundFacts currently has ${overviewData.database.totalFunds} funds. Live check on ${targetFund.name} shows NAV ${targetFund.nav}.`,
                  },
                },
              ],
            };
          },
        },
      },
    };

    const result = await runProjectAgent({
      question: 'How many funds are in the database and fetch live info for the first fund?',
      getStore: async () => store,
      saveStoreFn: async () => {},
      scrapeFn: async (meta) => ({
        ...targetFund,
        id: meta.id,
        retrievalTimestamp: new Date().toISOString(),
      }),
      groqClient: mockGroq,
    });

    assert.equal(result.status, 'answered');
    assert.equal(result.toolsUsed.length, 2);
    assert.equal(result.toolsUsed[0].tool, 'get_project_overview');
    assert.equal(result.toolsUsed[1].tool, 'fetch_live_fund_link');
    assert.equal(result.funds.length, 1);
    assert.equal(result.funds[0].liveFetched, true);
    assert.equal(result.disclaimer, 'Not investment advice.');
    assert.ok(Array.isArray(result.suggestedFollowUps) && result.suggestedFollowUps.length > 0);
  });

  it('POST /api/agent rejects empty input with 400 and declines investment advice', async () => {
    const store = await loadStore();
    const app = createApp({
      getStore: async () => store,
      agentRunner: async () => ({
        status: 'answered',
        funds: [],
        answer: 'ok',
        toolsUsed: [],
        suggestedFollowUps: [],
        freshnessNotice: null,
        disclaimer: 'Not investment advice.',
      }),
    });

    const server = app.listen(0);
    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      const emptyRes = await fetch(`${baseUrl}/api/agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: '   ' }),
      });
      const emptyBody = await emptyRes.json();
      assert.equal(emptyRes.status, 400);
      assert.equal(emptyBody.reason, 'empty_input');

      const adviceRes = await fetch(`${baseUrl}/api/agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Should I buy HDFC Mid Cap Fund?' }),
      });
      const adviceBody = await adviceRes.json();
      assert.equal(adviceRes.status, 200);
      assert.equal(adviceBody.status, 'declined');
      assert.equal(adviceBody.reason, 'investment_advice');
    } finally {
      server.close();
    }
  });
});
