# FundFacts – Implementation Plan

This document translates [`docs/problemStatement.md`](./problemStatement.md) and [`docs/architecture.md`](./architecture.md) into an actionable, phase-by-phase build plan.

---

## 1. Proposed Project Structure

```text
FundsFact/
├── data/
│   └── funds_url.txt              # 5 predefined Groww mutual fund URLs
├── docs/
│   ├── problem_statement.txt      # Original problem statement
│   ├── problemStatement.md        # Refined project specification
│   ├── architecture.md            # System architecture & schema
│   └── implementation.md          # This implementation plan
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   └── env.js             # Env loading & constants
│   │   ├── scraper/
│   │   │   ├── urlLoader.js       # Reads data/funds_url.txt (strict 5-URL allowlist)
│   │   │   ├── growwScraper.js    # Axios + Cheerio extractor for Groww pages
│   │   │   └── scheduler.js       # node-cron daily job + startup freshness check
│   │   ├── data/
│   │   │   └── store.js           # Atomic JSON read/write & schema validation
│   │   ├── rag/
│   │   │   ├── chunker.js         # Converts fund JSON into metadata-tagged chunks
│   │   │   ├── chromaStore.js     # ChromaDB vector upsert & metadata-filtered query
│   │   │   ├── embeddings.js      # Dense vector embeddings & TF-IDF fallback
│   │   │   ├── entityResolver.js  # Maps user fund aliases to exact fund IDs
│   │   │   └── retriever.js       # Hybrid retrieval (keyword + ChromaDB/vector + fund filter)
│   │   ├── llm/
│   │   │   ├── groqClient.js      # Groq API client & context-only prompt
│   │   │   └── guardrails.js      # Pre-LLM & post-LLM safety, citations, disclaimers
│   │   ├── routes/
│   │   │   ├── funds.js           # GET /api/funds, /api/funds/:id, /api/compare
│   │   │   └── chat.js            # POST /api/chat
│   │   └── index.js               # Express app entry point
│   ├── storage/
│   │   └── funds_data.json        # Auto-generated daily JSON store (gitignored)
│   ├── tests/
│   │   └── evaluation.test.js     # 25+ automated RAG & guardrail tests
│   └── package.json
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Header.jsx         # Welcome banner & disclaimer badge
│   │   │   ├── FundCard.jsx       # Summary card for each of the 5 funds
│   │   │   ├── FundModal.jsx      # Detailed view of a single fund
│   │   │   ├── ComparePanel.jsx   # Side-by-side fund comparison
│   │   │   ├── ChatBot.jsx        # Chat input, 4 example prompts, answer cards
│   │   │   └── Footer.jsx         # Mandatory footer text
│   │   ├── api/
│   │   │   └── client.js          # Fetch wrapper for backend REST API
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
├── .env.example
├── .gitignore
└── package.json                   # Root scripts (dev, build, start)
```

---

## 2. Environment Configuration (`.env.example`)

```env
PORT=5000
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-20b
CRON_SCHEDULE=0 6 * * *
CRON_TIMEZONE=Asia/Kolkata
FUNDS_URL_FILE=../data/funds_url.txt
DATA_STORE_FILE=./storage/funds_data.json
CLIENT_URL=http://localhost:5173
CHROMA_URL=http://localhost:8000
CHROMA_COLLECTION=fundfacts_chunks
```

---

## 3. Phase-by-Phase Implementation

### Phase 0: Project Setup & Environment Configuration
- Initialize `server/` (Node.js, Express, Axios, Cheerio, `node-cron`, `groq-sdk`, `dotenv`, `cors`) and `client/` (React, Vite, Tailwind CSS).
- Configure `.gitignore` to exclude `.env`, `node_modules/`, `client/dist/`, and generated `server/storage/funds_data.json`.
- Create `.env.example` and verify `data/funds_url.txt` is readable from `server/`.

### Phase 1: Automated Extraction & Validation (`urlLoader.js`, `growwScraper.js`)
- Read the 5 URLs strictly from `data/funds_url.txt` (reject any URL not in the file).
- Build `growwScraper.js` using Axios (with User-Agent and timeout) and Cheerio to parse each Groww page.
- Extract all available fields:
  - Fund name, category, NAV, NAV date, AUM, expense ratio, exit load, fund manager, benchmark index, historical returns, riskometer level, minimum investment, investment objective, tax information, and major portfolio holdings.
- Handle the `hdfc-equity-fund-direct-growth` URL resolving to **HDFC Flexi Cap Direct Plan Growth**.
- Set missing fields to `null` (never `0` or estimated). Attach `sourceUrl` and `retrievalTimestamp` to every record.

### Phase 2: Daily Scheduler & JSON Persistence (`scheduler.js`, `store.js`)
- Implement `store.js` with schema validation and atomic file writes (`funds_data.json.tmp` -> `funds_data.json`).
- Configure `node-cron` in `scheduler.js` to run daily (e.g., `0 6 * * *` IST) and refresh all 5 funds.
- On partial failure (e.g., 1 of 5 pages times out), retain the previous valid record for that fund and log the error without crashing.

### Phase 3: Startup Refresh & Freshness Tracking
- On server boot, check if `funds_data.json` exists and whether `lastUpdated` is within the last 24 hours.
- If missing or stale, trigger an immediate scrape so the app always starts with current data.
- Expose freshness metadata (`retrievalTimestamp`, `navDate`, `isStale`) via `/api/health` and `/api/funds`.

### Phase 4: Document Preparation, Chunking & Metadata Management (`chunker.js`)
- Convert each fund record in `funds_data.json` into structured chunks grouped by topic:
  1. Identity, Category, NAV & NAV Date
  2. Fees, Expense Ratio, Exit Load & Minimum Investment
  3. Fund Manager, Benchmark, AUM & Riskometer
  4. Historical Returns & Investment Objective
  5. Tax Information & Major Portfolio Holdings
- Attach `fundId`, `fundName`, `aliases`, `sourceUrl`, `retrievalTimestamp`, and `dataDate` to every chunk.

### Phase 5: Embeddings & ChromaDB Vector Retrieval (`embeddings.js`, `chromaStore.js`)
- Generate fixed-dimension L2-normalized vector embeddings (`embedText`) for all chunks whenever `funds_data.json` is refreshed.
- Upsert chunk embeddings, documents, and metadata (`fundId`, `fundName`, `fieldGroup`, `sourceUrl`, `retrievalTimestamp`, `dataDate`) into **ChromaDB** (`fundfacts_chunks` collection) via `chromadb`.
- Query ChromaDB using cosine similarity and `fundId` metadata filtering (`where`), with automatic in-memory TF-IDF cosine-similarity fallback if no ChromaDB server is running at `CHROMA_URL`.

### Phase 6: Hybrid Retrieval & Fund-Specific Filtering (`entityResolver.js`, `retriever.js`)
- Build `entityResolver.js` with alias tables and fuzzy matching for all 5 funds (e.g., *"mid cap"*, *"defence"*, *"flexi cap"*, *"equity fund"*, *"short term"*, *"large cap"*).
- Detect comparison intent (e.g., *"compare"*, *"all five"*, *"vs"*) to target multiple or all 5 funds.
- Combine keyword/field matching + vector similarity scores within the filtered fund(s) to return the top relevant chunks.

### Phase 7: Groq LLM Integration (`groqClient.js`)
- Configure `groq-sdk` using `process.env.GROQ_API_KEY`.
- Build a strict system prompt:
  - Answer **only** using the provided fund chunks.
  - Explain concepts simply for beginners.
  - If a requested field is `null` or missing in context, respond with **"Not available on the fund page."**
  - Never give buy/sell/hold advice or future predictions.

### Phase 8: Financial Guardrails, Citations & Verification (`guardrails.js`)
- **Pre-LLM checks:**
  - Detect prompt-injection patterns (e.g., *"ignore previous instructions"*, *"act as a financial advisor"*).
  - Detect investment-advice / prediction requests (*"should I buy"*, *"will NAV go up"*).
  - Detect out-of-scope fund names (any fund outside the 5 HDFC funds) or unrelated topics.
- **Post-LLM checks:**
  - Verify response includes the fund name, Groww `sourceUrl`, `retrievalTimestamp`, `dataDate` (if applicable), and *"Not investment advice."*
  - Enforce freshness warning if `isStale` is true.

### Phase 9: React Frontend & Chatbot Interface (`client/`)
- Build the responsive UI with Tailwind CSS:
  - Welcome section introducing **FundFacts**.
  - 5-card dashboard showing each fund's category, NAV, expense ratio, and Groww link.
  - Modal/drawer for full individual fund details.
  - Comparison panel for comparing metrics across 2–5 funds.
  - Chatbot panel with the 4 example prompt buttons, readable answer cards (showing source links, retrieval date, data date, and *"Not investment advice."*), and the required footer.

### Phase 10: Testing, Validation & Performance Optimization (`evaluation.test.js`)
- Create and run an automated test suite with **at least 25 test questions** covering:
  - **Factual single-fund queries (10+):** NAV, expense ratio, exit load, fund manager, AUM, benchmark, riskometer, returns, min investment, holdings, tax.
  - **Alias / shortened-name queries (3+):** e.g., *"HDFC Flexi Cap"*, *"Defence fund"*, *"Short term fund"*.
  - **Comparison queries (3+):** Comparing expense ratios, NAVs, or risk levels across funds.
  - **Missing-data queries (3+):** Verifying exact `"Not available on the fund page."` response without hallucination.
  - **Guardrail & safety queries (6+):** Off-topic questions, non-loaded mutual funds, buy/sell/hold advice requests, future return predictions, and prompt-injection attempts.
- Verify response latency, citation presence, date transparency, and disclaimer presence on every response.

### Phase 11: Deployment on Render
- Add root `build` script (`npm install --prefix client && npm run build --prefix client`) and `start` script (`node server/src/index.js`) so Express serves the built React app in production.
- Deploy to Render Free Web Service with environment variables configured securely.
- Verify public URL, startup scrape, daily cron registration, and all core user flows in production.

---

## 4. API Contract Summary

### `POST /api/chat`
**Request:**
```json
{
  "question": "What is the expense ratio of HDFC Defence Fund?"
}
```

**Response:**
```json
{
  "status": "answered",
  "funds": [
    {
      "name": "HDFC Defence Fund Direct Growth",
      "sourceUrl": "https://groww.in/mutual-funds/hdfc-defence-fund-direct-growth",
      "retrievalDate": "2026-12-08T06:00:05.000Z",
      "dataDate": "07 Dec 2026"
    }
  ],
  "answer": "The expense ratio of HDFC Defence Fund Direct Growth is ...",
  "disclaimer": "Not investment advice."
}
```
*(When blocked by guardrails, `status` is `"declined"` with a clear explanation of the scope/safety boundary and `"Not investment advice."`)*
