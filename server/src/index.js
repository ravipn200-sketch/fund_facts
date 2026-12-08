import { ENV } from './config/env.js';
import { createApp } from './app.js';
import { HybridRetriever } from './rag/retriever.js';
import { initScheduler } from './scraper/scheduler.js';

const retriever = new HybridRetriever();
const app = createApp({ retriever });

async function start() {
  await initScheduler({
    onUpdated: async (store) => {
      await retriever.updateFromStore(store);
      console.log(
        `[RAG] Indexed ${retriever.funds.length} funds (${retriever.chunks.length} chunks, vector=${
          retriever.chroma?.available ? 'chromadb' : 'in-memory'
        }).`
      );
    },
  });

  app.listen(ENV.PORT, () => {
    console.log(`[Server] FundFacts listening on http://localhost:${ENV.PORT}`);
  });
}

start().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
