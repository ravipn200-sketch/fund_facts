import { Router } from 'express';
import { runAgentPreGuardrails, runProjectAgent } from '../llm/agent.js';
import { buildDeclinedResponse } from '../llm/guardrails.js';

export function createAgentRouter({ getStore, retriever, agentRunner = runProjectAgent } = {}) {
  const router = Router();

  router.post('/', async (req, res) => {
    const preCheck = await runAgentPreGuardrails(req.body?.question, getStore);
    const store = await getStore();
    const loadedFunds = store?.funds || retriever?.funds || [];

    if (!preCheck.allowed) {
      const payload = buildDeclinedResponse({
        reason: preCheck.reason,
        message: preCheck.message,
        loadedFunds,
      });
      return res.status(preCheck.httpStatus).json({
        ...payload,
        toolsUsed: [],
        suggestedFollowUps: [
          'How many funds are in the database?',
          'Which fund has the highest 1Y return?',
          'Compare HDFC Mid Cap Fund and Parag Parikh Flexi Cap Fund.',
        ],
      });
    }

    try {
      const result = await agentRunner({
        question: preCheck.sanitizedQuestion,
        history: req.body?.history,
        language: req.body?.language || 'en-IN',
        getStore,
        retriever,
      });
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        status: 'error',
        error: err.message || 'Agent failed to process your question.',
        disclaimer: 'Not investment advice.',
      });
    }
  });

  return router;
}
