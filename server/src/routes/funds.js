import { Router } from 'express';

export function createFundsRouter({ getStore }) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const store = await getStore();
    if (!store || !Array.isArray(store.funds) || store.funds.length === 0) {
      return res.status(503).json({
        error: 'Fund data is currently initializing. Please try again shortly.',
      });
    }

    const funds = store.funds.map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      sourceUrl: f.sourceUrl,
      retrievalTimestamp: f.retrievalTimestamp,
      lastSuccessfulRetrievalAt: f.lastSuccessfulRetrievalAt || f.retrievalTimestamp,
      lastAttemptedRetrievalAt: f.lastAttemptedRetrievalAt || f.retrievalTimestamp,
      isStale: Boolean(f.isStale),
      nav: f.nav,
      navDate: f.navDate,
      dailyNavChange: f.dailyNavChange || null,
      aum: f.aum,
      expenseRatio: f.expenseRatio,
      exitLoad: f.exitLoad,
      fundManager: f.fundManager,
      benchmarkIndex: f.benchmarkIndex,
      riskometer: f.riskometer,
      historicalReturns: f.historicalReturns,
      minimumInvestment: f.minimumInvestment,
      parameterStatus: f.parameterStatus || null,
      recentChangesCount: Array.isArray(f.changeLog) ? f.changeLog.length : 0,
    }));

    return res.json({
      lastUpdated: store.lastUpdated,
      lastAttemptedAt: store.lastAttemptedAt || store.lastUpdated,
      funds,
    });
  });

  router.get('/compare', async (req, res) => {
    const store = await getStore();
    if (!store || !Array.isArray(store.funds) || store.funds.length === 0) {
      return res.status(503).json({
        error: 'Fund data is currently initializing. Please try again shortly.',
      });
    }

    const rawParam = String(req.query.funds || '').trim();
    const requestedIds = rawParam
      ? rawParam.split(',').map((s) => s.trim()).filter(Boolean)
      : store.funds.map((f) => f.id);

    const selectedFunds = store.funds.filter((f) => requestedIds.includes(f.id));
    if (selectedFunds.length === 0) {
      return res.status(404).json({ error: 'No matching funds found for comparison.' });
    }

    return res.json({
      lastUpdated: store.lastUpdated,
      disclaimer: 'Not investment advice.',
      funds: selectedFunds,
    });
  });

  router.get('/:id', async (req, res) => {
    const store = await getStore();
    const fund = store?.funds?.find((f) => f.id === req.params.id);
    if (!fund) {
      return res.status(404).json({ error: 'Fund not found among the five loaded Groww funds.' });
    }
    return res.json({ fund });
  });

  return router;
}
