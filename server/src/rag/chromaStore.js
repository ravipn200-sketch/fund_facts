import { ChromaClient } from 'chromadb';
import { ENV } from '../config/env.js';
import { embedText } from './embeddings.js';

/**
 * Manages indexing and querying FundFacts chunks in ChromaDB,
 * with graceful fallback when a ChromaDB server is not running.
 */
export class ChromaVectorStore {
  constructor({ url = ENV.CHROMA_URL, collectionName = ENV.CHROMA_COLLECTION } = {}) {
    this.url = url;
    this.collectionName = collectionName;
    const parsed = new URL(this.url);
    this.client = new ChromaClient({
      ssl: parsed.protocol === 'https:',
      host: parsed.hostname,
      port: Number(parsed.port) || (parsed.protocol === 'https:' ? 443 : 8000),
    });
    this.collection = null;
    this.available = false;
  }

  async syncChunks(chunks, idf) {
    if (!chunks || chunks.length === 0) return false;
    try {
      this.collection = await this.client.getOrCreateCollection({
        name: this.collectionName,
        embeddingFunction: null,
        metadata: { 'hnsw:space': 'cosine' },
      });

      const ids = chunks.map((c) => c.id);
      const documents = chunks.map((c) => c.text);
      const embeddings = chunks.map((c) =>
        embedText(`${c.text} ${(c.keywords || []).join(' ')}`, idf)
      );
      const metadatas = chunks.map((c) => ({
        fundId: c.fundId,
        fundName: c.fundName,
        fieldGroup: c.fieldGroup,
        sourceUrl: c.sourceUrl,
        retrievalTimestamp: c.retrievalTimestamp || '',
        dataDate: c.dataDate || '',
      }));

      await this.collection.upsert({ ids, embeddings, metadatas, documents });
      this.available = true;
      return true;
    } catch (err) {
      this.available = false;
      this.collection = null;
      console.warn(
        `[ChromaDB] Server not reachable at ${this.url} (${err.message}). Using in-memory vector fallback.`
      );
      return false;
    }
  }

  async querySimilar({ queryText, fundIds, nResults = 10, idf }) {
    if (!this.available || !this.collection) {
      return null;
    }

    try {
      const where =
        fundIds.length === 1 ? { fundId: fundIds[0] } : { fundId: { $in: fundIds } };

      const result = await this.collection.query({
        queryEmbeddings: [embedText(queryText, idf)],
        nResults,
        where,
      });

      const ids = result.ids?.[0] || [];
      const distances = result.distances?.[0] || [];
      const scores = new Map();

      ids.forEach((id, idx) => {
        const dist = distances[idx] ?? 1;
        // Convert cosine distance [0, 2] to similarity [0, 1]
        const similarity = Math.max(0, 1 - dist);
        scores.set(id, similarity);
      });

      return scores;
    } catch (err) {
      console.warn(`[ChromaDB] Query failed (${err.message}); falling back to in-memory vectors.`);
      return null;
    }
  }
}
