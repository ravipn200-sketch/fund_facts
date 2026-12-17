import { buildChunksFromStore } from './chunker.js';
import { ChromaVectorStore } from './chromaStore.js';
import { buildVectorIndex, scoreQueryAgainstChunk, tokenize } from './embeddings.js';
import { resolveFundEntities } from './entityResolver.js';

function computeKeywordScore(query, chunk) {
  const qLower = query.toLowerCase();
  const queryTokens = new Set(tokenize(query));
  let hits = 0;

  for (const kw of chunk.keywords || []) {
    if (qLower.includes(kw)) {
      hits += 2;
    } else {
      const kwTokens = tokenize(kw);
      if (kwTokens.some((t) => queryTokens.has(t))) {
        hits += 1;
      }
    }
  }

  const textLower = chunk.text.toLowerCase();
  for (const token of queryTokens) {
    if (textLower.includes(token)) {
      hits += 0.5;
    }
  }

  return Math.min(1, hits / 6);
}

/**
 * Hybrid retriever combining fund-specific filtering, keyword matching,
 * and ChromaDB vector similarity (with automatic in-memory fallback).
 */
export class HybridRetriever {
  constructor({ useChroma = true } = {}) {
    this.funds = [];
    this.chunks = [];
    this.vectorIndex = null;
    this.useChroma = useChroma;
    this.chroma = useChroma ? new ChromaVectorStore() : null;
  }

  async updateFromStore(store) {
    this.funds = store?.funds || [];
    this.chunks = buildChunksFromStore(store);
    this.vectorIndex = buildVectorIndex(this.chunks);

    if (this.chroma) {
      await this.chroma.syncChunks(this.chunks, this.vectorIndex.idf);
    }
  }

  async retrieve(question, { topKPerFund = 2 } = {}) {
    const resolution = resolveFundEntities(question, this.funds);

    if (resolution.status !== 'resolved') {
      return {
        resolution,
        chunks: [],
        matchedFunds: [],
      };
    }

    const allowedFundSet = new Set(resolution.fundIds);
    const filteredChunks = this.chunks.filter((c) => allowedFundSet.has(c.fundId));

    const chromaScores = this.chroma
      ? await this.chroma.querySimilar({
          queryText: question,
          fundIds: resolution.fundIds,
          nResults: Math.max(10, filteredChunks.length),
          idf: this.vectorIndex?.idf,
        })
      : null;

    const scored = filteredChunks.map((chunk) => {
      const keywordScore = computeKeywordScore(question, chunk);
      const vectorScore = chromaScores
        ? chromaScores.get(chunk.id) ?? 0
        : scoreQueryAgainstChunk(question, chunk.id, this.vectorIndex);
      const hybridScore = 0.55 * keywordScore + 0.45 * vectorScore;
      return { ...chunk, keywordScore, vectorScore, hybridScore };
    });

    const selected = [];
    const limitPerFund =
      resolution.fundIds.length > 6 ? 1 : resolution.isComparison ? Math.min(2, topKPerFund) : 3;

    for (const fundId of resolution.fundIds) {
      const fundChunks = scored
        .filter((c) => c.fundId === fundId)
        .sort((a, b) => b.hybridScore - a.hybridScore)
        .slice(0, limitPerFund);
      selected.push(...fundChunks);
    }

    const matchedFunds = this.funds.filter((f) => allowedFundSet.has(f.id));

    return {
      resolution,
      chunks: selected,
      matchedFunds,
      vectorBackend: chromaScores ? 'chromadb' : 'in-memory',
    };
  }
}
