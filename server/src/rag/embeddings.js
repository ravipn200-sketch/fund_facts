/**
 * Lightweight, deterministic TF-IDF vector embedding and cosine similarity engine.
 * Rebuilds in milliseconds whenever funds_data.json is refreshed.
 */

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s%]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function buildTermFreq(tokens) {
  const tf = new Map();
  for (const token of tokens) {
    tf.set(token, (tf.get(token) || 0) + 1);
  }
  return tf;
}

function toNormalizedVector(tf, idf) {
  const vec = new Map();
  let normSq = 0;
  for (const [term, count] of tf.entries()) {
    const weight = (1 + Math.log(count)) * (idf.get(term) || 1);
    vec.set(term, weight);
    normSq += weight * weight;
  }
  const norm = Math.sqrt(normSq) || 1;
  for (const [term, weight] of vec.entries()) {
    vec.set(term, weight / norm);
  }
  return vec;
}

export function cosineSimilarity(vecA, vecB) {
  let dot = 0;
  for (const [term, weightA] of vecA.entries()) {
    const weightB = vecB.get(term);
    if (weightB !== undefined) {
      dot += weightA * weightB;
    }
  }
  return dot;
}

/**
 * Builds an in-memory vector index from chunks.
 */
export function buildVectorIndex(chunks) {
  const docCount = chunks.length || 1;
  const docFreq = new Map();
  const tokenizedDocs = chunks.map((chunk) => {
    const tokens = tokenize(`${chunk.text} ${(chunk.keywords || []).join(' ')}`);
    const unique = new Set(tokens);
    for (const term of unique) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
    return tokens;
  });

  const idf = new Map();
  for (const [term, df] of docFreq.entries()) {
    idf.set(term, Math.log((docCount + 1) / (df + 1)) + 1);
  }

  const vectors = new Map();
  chunks.forEach((chunk, idx) => {
    const tf = buildTermFreq(tokenizedDocs[idx]);
    vectors.set(chunk.id, toNormalizedVector(tf, idf));
  });

  return { idf, vectors };
}

export const EMBEDDING_DIM = 256;

function hashToken(token) {
  let h = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % EMBEDDING_DIM;
}

/**
 * Produces a fixed-dimension L2-normalized dense vector for ChromaDB upsert/query.
 */
export function embedText(text, idf = null) {
  const vec = new Array(EMBEDDING_DIM).fill(0);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vec;

  const tf = buildTermFreq(tokens);
  for (const [term, count] of tf.entries()) {
    const idx = hashToken(term);
    const weight = (1 + Math.log(count)) * (idf?.get(term) || 1);
    vec[idx] += weight;
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    vec[i] = vec[i] / norm;
  }
  return vec;
}

/**
 * Computes cosine similarity between the query and a candidate chunk.
 */
export function scoreQueryAgainstChunk(query, chunkId, vectorIndex) {
  if (!vectorIndex) return 0;
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return 0;
  const queryVec = toNormalizedVector(buildTermFreq(queryTokens), vectorIndex.idf);
  const chunkVec = vectorIndex.vectors.get(chunkId);
  if (!chunkVec) return 0;
  return cosineSimilarity(queryVec, chunkVec);
}
