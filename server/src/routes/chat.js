import { Router } from 'express';
import { generateGroundedAnswer } from '../llm/groqClient.js';
import {
  buildDeclinedResponse,
  buildVerifiedResponse,
  runPreGuardrails,
} from '../llm/guardrails.js';

export function createChatRouter({ retriever, answerGenerator = generateGroundedAnswer }) {
  const router = Router();

  router.post('/', async (req, res) => {
    const preCheck = runPreGuardrails(req.body?.question);
    if (!preCheck.allowed) {
      const payload = buildDeclinedResponse({
        reason: preCheck.reason,
        message: preCheck.message,
        loadedFunds: retriever.funds,
      });
      return res.status(preCheck.httpStatus).json(payload);
    }

    const question = preCheck.sanitizedQuestion;
    const { resolution, chunks, matchedFunds } = await retriever.retrieve(question);

    if (resolution.status === 'out_of_scope') {
      return res.json(
        buildDeclinedResponse({
          reason: 'out_of_scope',
          message:
            'I can only answer factual questions about the five predefined HDFC mutual funds loaded from Groww. Questions about other mutual funds or external schemes are outside my scope.',
          loadedFunds: retriever.funds,
        })
      );
    }

    if (resolution.status === 'ambiguous') {
      const fundNames = retriever.funds.map((f) => f.name).join(', ');
      return res.json(
        buildDeclinedResponse({
          reason: 'ambiguous_fund',
          message: `Please specify which of the five loaded HDFC mutual funds you are asking about: ${fundNames}.`,
          loadedFunds: retriever.funds,
        })
      );
    }

    if (resolution.status === 'unresolved' || chunks.length === 0) {
      return res.json(
        buildDeclinedResponse({
          reason: 'off_topic',
          message:
            'I can only answer factual questions about the five predefined HDFC mutual funds (NAV, expense ratio, exit load, fund manager, AUM, returns, benchmark, riskometer, minimum investment, objective, tax info, and holdings).',
          loadedFunds: retriever.funds,
        })
      );
    }

    try {
      const answerText = await answerGenerator({ question, chunks });
      const verified = buildVerifiedResponse({ answerText, matchedFunds });
      return res.json(verified);
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        status: 'error',
        error: err.message || 'Failed to process your question.',
        disclaimer: 'Not investment advice.',
      });
    }
  });

  return router;
}
