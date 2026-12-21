import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { ENV } from './config/env.js';
import { isStoreStale, loadStore } from './data/store.js';
import { getSchedulerStatus } from './scraper/scheduler.js';
import { createFundsRouter } from './routes/funds.js';
import { createChatRouter } from './routes/chat.js';
import { createAgentRouter } from './routes/agent.js';

export function createApp({ retriever, getStore = () => loadStore(), answerGenerator, agentRunner } = {}) {
  const app = express();

  app.use(
    cors({
      origin: ENV.NODE_ENV === 'production' ? true : ENV.CLIENT_URL,
    })
  );
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', async (_req, res) => {
    const store = await getStore();
    res.json({
      status: store?.funds?.length > 0 ? 'ok' : 'initializing',
      fundCount: store?.funds?.length || 0,
      lastUpdated: store?.lastUpdated || null,
      lastAttemptedAt: store?.lastAttemptedAt || null,
      isStale: isStoreStale(store, { expectedCount: store?.funds?.length || 1 }),
      scheduler: getSchedulerStatus(),
    });
  });

  app.use('/api/funds', createFundsRouter({ getStore }));
  app.use('/api/compare', async (req, res, next) => {
    req.url = '/compare' + (req.url === '/' ? '' : req.url);
    return createFundsRouter({ getStore })(req, res, next);
  });
  app.use('/api/chat', createChatRouter({ retriever, answerGenerator }));
  app.use('/api/agent', createAgentRouter({ getStore, retriever, agentRunner }));

  if (fs.existsSync(ENV.CLIENT_DIST_DIR)) {
    app.use(express.static(ENV.CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(`${ENV.CLIENT_DIST_DIR}/index.html`);
    });
  }

  return app;
}
