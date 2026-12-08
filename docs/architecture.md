# FundFacts – System Architecture

## 1. Architectural Overview

**FundFacts** is a source-grounded Retrieval-Augmented Generation (RAG) web application that answers natural-language questions about **five predefined HDFC mutual funds** sourced exclusively from Groww.

Rather than relying on a static manual spreadsheet, the system uses an **automated daily scheduler** (`node-cron`) and startup check to fetch live data from the five URLs in [`data/funds_url.txt`](../data/funds_url.txt), validate and store the records in a structured **JSON** store, index them for **hybrid retrieval** (keyword + semantic search), and generate beginner-friendly, source-cited answers via the **Groq API** under strict financial guardrails.

---

## 2. High-Level System Diagram

```mermaid
flowchart TD
    URLs["data/funds_url.txt (5 Groww URLs)"] --> Scheduler["Daily Scheduler (node-cron) & Startup Check"]
    Scheduler --> Scraper["Scraper Service (Axios + Cheerio)"]
    Scraper --> Validator["Schema Validator & Timestamp Tagger"]
    Validator --> Store[("Structured JSON Store (funds_data.json)")]
    Store --> Indexer["Chunker, Keyword Index & Vector Embeddings"]

    User["User (Browser)"] --> Frontend["React + Vite + Tailwind UI"]
    Frontend --> API["Express.js REST API"]
    API --> PreGuard["Pre-LLM Guardrails (Injection, Off-Topic, Advice Check)"]
    PreGuard --> Retriever["Hybrid Retriever (Fund Filter + Keyword + Vector)"]
    Indexer --> Retriever
    Retriever --> Groq["Groq LLM (Context-Only Generation)"]
    Groq --> PostGuard["Post-LLM Verifier (Citations, Dates, Disclaimer, Missing Data)"]
    PostGuard --> Frontend
```

---

## 3. Core Components

### 3.1 Frontend (`client/`)
- **Stack:** React.js, Vite, Tailwind CSS (responsive layout).
- **Views & Components:**
  - **Welcome Header:** Introduces FundFacts and its non-advisory purpose.
  - **Five Mutual Fund Dashboard:** Displays 5 cards (one per fund from `data/funds_url.txt`) with category, NAV, NAV date, expense ratio, riskometer level, and direct Groww link.
  - **Fund Detail Drawer / Modal:** Shows all extracted fields (AUM, exit load, fund manager, benchmark, historical returns, minimum investment, investment objective, tax info, major holdings) plus retrieval timestamp.
  - **Comparison View:** Side-by-side factual comparison across selected funds (up to all 5) using only available JSON fields.
  - **AI Chatbot Interface:**
    - 4 clickable example prompts:
      - *"What is the NAV of HDFC Mid Cap Fund?"*
      - *"Compare the expense ratios of all five funds."*
      - *"Who is the fund manager of HDFC Defence Fund?"*
      - *"Explain the exit load of HDFC Short Term Fund."*
    - **Answer Cards:** Render the fund name, plain-language explanation, clickable Groww source URL, retrieval date, data date (e.g., NAV date), and *"Not investment advice."* disclaimer.
  - **Required Footer:**
    > *"FundFacts provides factual mutual fund information sourced from the selected Groww pages. Not investment advice. Verify all information on the original fund page."*

### 3.2 Backend REST API (`server/`)
- **Stack:** Node.js, Express.js.
- **Endpoints:**
  - `GET /api/health` — Service health, last successful scrape timestamp, and loaded fund count.
  - `GET /api/funds` — Returns summary list of all 5 funds with metadata and retrieval timestamps.
  - `GET /api/funds/:id` — Returns full structured details for a specific fund.
  - `GET /api/compare?funds=id1,id2,...` — Returns structured comparison matrix for requested funds.
  - `POST /api/chat` — Accepts `{ question }`, runs guardrails + hybrid retrieval + Groq generation + verification, and returns a structured answer card payload.

### 3.3 Data Ingestion & Daily Scheduler
- **Input:** [`data/funds_url.txt`](../data/funds_url.txt) (strictly the 5 approved Groww URLs).
- **Scraper (`Axios` + `Cheerio`):**
  - Fetches each Groww page respecting request headers, timeouts, and rate limits.
  - Extracts structured fund data (parsing Groww page DOM / embedded JSON state where present).
  - Resolves URL-to-fund identity (including `hdfc-equity-fund-direct-growth` -> *HDFC Flexi Cap Direct Plan Growth*).
- **Daily Scheduler (`node-cron`):**
  - Runs automatically once per day (configurable via `CRON_SCHEDULE`, e.g., daily after market/NAV update) to fetch fresh values.
  - Also runs on server startup if `funds_data.json` does not exist or is older than 24 hours.
  - **Safe Persistence:** Writes atomically; if a single fund fetch fails, preserves the last valid record and flags freshness/staleness rather than corrupting data or fabricating values.
  - **Missing Fields:** Any field absent on the Groww page is stored as `null` (never `0` or estimated).

### 3.4 Document Chunking & Hybrid Retrieval
- **Chunking:** Each fund's JSON record is split into focused, self-contained text chunks (e.g., `overview_nav`, `fees_exit_load`, `manager_benchmark`, `returns_risk`, `holdings_tax_objective`), each tagged with:
  - `fundId`, `fundName`, `aliases`
  - `fieldGroup`
  - `sourceUrl`, `retrievalTimestamp`, `dataDate`
- **Entity Resolution:** Maps shortened or informal user queries (e.g., *"HDFC Mid Cap"*, *"Defence fund"*, *"Short term debt"*, *"Flexi cap"*, *"Large cap"*) to the exact `fundId`(s), or selects all 5 funds for comparison queries.
- **Hybrid Search:**
  1. **Keyword / Lexical Search:** Exact field and term matching (e.g., `NAV`, `expense ratio`, `exit load`, `AUM`, `Sharpe`, `holdings`) + BM25/TF-IDF scoring.
  2. **Semantic Vector Search:** Cosine similarity over chunk embeddings.
  3. **Fund-Specific Filtering:** Filters candidate chunks to the resolved fund(s) before ranking, preventing cross-fund leakage.

### 3.5 LLM Generation (Groq API)
- **Provider:** Groq API free tier (`GROQ_API_KEY` stored in `.env`, never committed).
- **Prompting Strategy:**
  - Receives **only** the retrieved JSON/chunk context for the matched fund(s).
  - Instructed to explain in simple, beginner-friendly language.
  - Instructed to output **"Not available on the fund page."** if the requested field is `null` or absent in the retrieved context.
  - Strictly prohibited from giving buy/sell/hold advice or predicting future returns.

### 3.6 Guardrails & Answer Verification
1. **Pre-LLM Guardrails:**
   - **Prompt Injection Filter:** Rejects/ignores attempts to override system rules, reveal prompts, or inject external data.
   - **Off-Topic / Out-of-Scope Filter:** Declines questions about non-loaded mutual funds (e.g., SBI, Axis, Nippon, or other HDFC schemes) or unrelated topics with a clear explanation of the 5-fund scope.
   - **Advice / Prediction Filter:** Blocks requests asking *"Should I buy/sell/hold?"* or *"What will the NAV be next year?"*.
2. **Post-LLM Verification:**
   - Ensures every factual response includes:
     - Mutual fund name
     - Clear explanation
     - Original Groww URL
     - Retrieval date (`retrievalTimestamp`)
     - Data date (`dataDate` / `navDate`, when applicable)
     - Mandatory disclaimer: *"Not investment advice."*
   - Enforces exact `"Not available on the fund page."` phrasing when data is missing.
   - Flags freshness limitations if `retrievalTimestamp` is stale or unavailable.

---

## 4. Structured JSON Data Schema (`funds_data.json`)

```json
{
  "lastUpdated": "2026-12-08T06:00:00.000Z",
  "funds": [
    {
      "id": "hdfc-mid-cap-fund-direct-growth",
      "name": "HDFC Mid Cap Fund Direct Growth",
      "aliases": ["hdfc mid cap", "mid cap fund", "hdfc midcap"],
      "category": "Mid Cap Equity",
      "sourceUrl": "https://groww.in/mutual-funds/hdfc-mid-cap-fund-direct-growth",
      "retrievalTimestamp": "2026-12-08T06:00:05.000Z",
      "nav": "₹...",
      "navDate": "07 Dec 2026",
      "aum": "₹...",
      "expenseRatio": "...%",
      "exitLoad": "...",
      "fundManager": "...",
      "benchmarkIndex": "...",
      "historicalReturns": {
        "1Y": "...%",
        "3Y": "...%",
        "5Y": "...%"
      },
      "riskometer": "Very High",
      "minimumInvestment": {
        "sip": "₹...",
        "lumpsum": "₹..."
      },
      "investmentObjective": "...",
      "taxInformation": "...",
      "majorHoldings": ["..."]
    }
  ]
}
```

---

## 5. Deployment Architecture (Render)

- **Hosting:** Render Free Web Service running the Node.js/Express backend (which can also serve the built Vite static bundle `client/dist`, or deploy frontend/backend separately).
- **Environment Variables:** Configured in Render dashboard (`GROQ_API_KEY`, `GROQ_MODEL`, `CRON_SCHEDULE`, `NODE_ENV`).
- **Ephemeral Filesystem Handling:** Because Render free tier restarts/spins down instances, the server runs an automatic startup check: if `funds_data.json` is missing or stale, it triggers an immediate scrape of the 5 URLs before/as it serves requests, and `node-cron` keeps it refreshed daily while active.
