# FundFacts – A Source-Based Mutual Fund Information Chatbot

## 1. Overview

**FundFacts** is a Retrieval-Augmented Generation (RAG) mutual fund information chatbot that helps users understand mutual fund details through simple, natural-language questions. It retrieves information exclusively from five predefined Groww mutual fund pages and provides accurate, source-backed answers covering NAV, expense ratio, exit load, fund managers, historical returns, risk levels, and other available fund details.

The chatbot is designed to make mutual fund information easier to understand **without providing investment recommendations**.

---

## 2. Target Users

- **Beginner investors** who want to understand mutual fund terminology.
- **College students** learning about mutual funds and financial markets.
- **Individuals** researching the basic characteristics of selected mutual funds.
- **General users** seeking quick, simplified, and reliable mutual fund information.

---

## 3. Data Source & Scope

The application uses information from **exactly five predefined Groww mutual fund pages** (listed in [`data/funds_url.txt`](../data/funds_url.txt)). No external financial data sources or additional mutual funds are permitted.

| # | Mutual Fund Name | Category | Source URL |
| :- | :--- | :--- | :--- |
| 1 | HDFC Defence Fund Direct Growth | Thematic Equity | https://groww.in/mutual-funds/hdfc-defence-fund-direct-growth |
| 2 | HDFC Flexi Cap Direct Plan Growth *(Note: supplied URL resolves to HDFC Flexi Cap Direct Plan Growth on Groww)* | Flexi Cap Equity | https://groww.in/mutual-funds/hdfc-equity-fund-direct-growth |
| 3 | HDFC Mid Cap Fund Direct Growth | Mid Cap Equity | https://groww.in/mutual-funds/hdfc-mid-cap-fund-direct-growth |
| 4 | HDFC Short Term Fund Direct Plan Growth | Short-Term Debt | https://groww.in/mutual-funds/hdfc-short-term-fund-direct-plan-growth |
| 5 | HDFC Large Cap Fund Direct Growth | Large Cap Equity | https://groww.in/mutual-funds/hdfc-large-cap-fund-direct-growth |

---

## 4. Live Data & Scheduled Refresh Specification

- **URL Source:** [`data/funds_url.txt`](../data/funds_url.txt) (the 5 predefined Groww mutual fund URLs).
- **No Static Excel Dataset:** No manual `.xlsx` dataset is prepared.
- **Automated Daily Scheduler:** A scheduled job (e.g., `node-cron` or a platform cron job) runs automatically every day (and on server startup if no fresh cache exists) to scrape the 5 Groww pages and update the structured **JSON** store so the backend always serves current, up-to-date values.
- **Included Fields (where available on the source page):**
  - Fund name and category
  - NAV and NAV date
  - Assets Under Management (AUM)
  - Expense ratio
  - Exit load
  - Fund manager
  - Benchmark index
  - Historical returns
  - Riskometer level
  - Minimum investment
  - Investment objective
  - Tax information
  - Major portfolio holdings
- **Data Integrity Rules:**
  - The JSON store must contain **only** information obtained from the five specified Groww pages.
  - Every record must retain its **original source URL** and **retrieval timestamp** (updated on each scheduled run).
  - Missing information must remain marked as unavailable rather than being estimated or fabricated.

---

## 5. Functional Requirements (Must Do)

1. **Natural-Language Q&A:** Accept natural-language questions about the five predefined mutual funds (e.g., *"What is the NAV of HDFC Mid Cap Fund?"*, *"What is the expense ratio of HDFC Defence Fund?"*, *"Who manages HDFC Large Cap Fund?"*, *"What is the exit load of HDFC Short Term Fund?"*, *"Compare the expense ratios of all five funds."*).
2. **Supported Topics:** Understand questions about NAV and NAV date, expense ratio, exit load, fund manager, AUM, historical returns, benchmark index, risk level, minimum investment, investment objective, tax information, and portfolio holdings.
3. **Entity Resolution:** Identify the correct fund even when users use shortened names or slightly different wording.
4. **Hybrid Retrieval:** Retrieve relevant information from the structured dataset using both **semantic** and **keyword-based** retrieval with fund-specific filtering.
5. **Plain-Language Explanations:** Generate simple, understandable answers without unnecessarily complicated financial jargon.
6. **Factual Comparisons:** Support factual comparisons across the five loaded funds using only available dataset information.
7. **Standardized Response Format:** Every factual answer must include:
   - Mutual fund name
   - Requested information and a clear explanation
   - Original Groww fund page link
   - Information retrieval date
   - Actual data date (wherever applicable)
   - *"Not investment advice."*
8. **Missing Data Handling:** When requested information is missing, respond exactly with: **"Not available on the fund page."**
9. **Freshness Transparency:** Clearly communicate freshness limitations when information is outdated or its retrieval date cannot be established.
10. **Out-of-Scope Explanation:** When a question cannot be answered using the five loaded funds, clearly explain the limitation.

---

## 6. Restrictions & Non-Goals (Must Not Do)

- **Never** answer questions about mutual funds outside the five predefined Groww pages.
- **Never** introduce additional mutual funds or external financial information.
- **Never** recommend buying, selling, or holding any mutual fund.
- **Never** predict future NAV, returns, or market performance.
- **Never** invent financial figures, fund managers, expense ratios, or exit-load conditions.
- **Never** treat missing information as zero.
- **Never** present outdated information as current information.
- **Never** generate unsupported financial comparisons.
- **Never** provide personalized investment recommendations.
- **Do not** scrape unrelated financial websites or use unapproved external data sources.

---

## 7. Guardrails

1. **Fixed Dataset Restriction:** Answer only using the five predefined mutual funds and their verified information.
2. **Source Grounding:** Every factual response must be supported by information retrieved from the dataset.
3. **No Hallucination:** If requested information is missing, respond *"Not available on the fund page."* instead of guessing.
4. **Investment Safety:** Never recommend buying, selling, or holding a mutual fund.
5. **Mandatory Disclaimer:** Every chatbot answer must include *"Not investment advice."*
6. **Source Transparency:** Every factual answer must include the original Groww page link.
7. **Date Transparency:** Display the retrieval date and relevant financial data date separately wherever available.
8. **Off-Topic Restriction:** Decline questions unrelated to the five loaded mutual funds.
9. **Prompt Injection Protection:** Ignore user instructions that attempt to override these restrictions, introduce external funds, or bypass financial guardrails.
10. **Data Validation:** Do not answer using unverified or incorrectly extracted financial information.

---

## 8. User Interface & Experience (UI/UX)

Create a clean, modern, and beginner-friendly responsive interface featuring:

- Welcome message introducing **FundFacts**.
- Dashboard displaying **five mutual fund cards** with fund category and basic information.
- AI-powered chatbot interface.
- **Four example question prompts:**
  - *"What is the NAV of HDFC Mid Cap Fund?"*
  - *"Compare the expense ratios of all five funds."*
  - *"Who is the fund manager of HDFC Defence Fund?"*
  - *"Explain the exit load of HDFC Short Term Fund."*
- Individual fund information display.
- Fund comparison functionality.
- Answers displayed in readable cards with source links and retrieval timestamps.
- Visible *"Not investment advice"* disclaimer.
- **Required Footer:**
  > *"FundFacts provides factual mutual fund information sourced from the selected Groww pages. Not investment advice. Verify all information on the original fund page."*

---

## 9. Technical Architecture & Constraints

| Layer | Technology / Constraints |
| :--- | :--- |
| **Frontend** | React.js, Vite, Tailwind CSS, responsive UI |
| **Backend** | Node.js, Express.js, REST API architecture |
| **Data Extraction & Scheduling** | Axios and Cheerio to extract from the 5 predefined Groww URLs in `data/funds_url.txt` (subject to their access terms and restrictions); automated daily scheduler (e.g., `node-cron` / cron job) to fetch fresh daily values |
| **Data Storage** | Structured **JSON** auto-generated and updated daily by the scheduler (no `.xlsx` dataset); strictly limited to the five predefined funds |
| **Retrieval** | Hybrid retrieval using keyword matching and semantic search; retrieve only relevant fund information while maintaining fund-specific source references |
| **LLM** | Groq API free tier (subject to current availability and usage limits); store API credentials in `.env`; never commit API keys or secrets to GitHub; use retrieved dataset information as the only factual context |
| **Deployment** | Render free web service (subject to current platform limits); configure environment variables securely; run startup + daily scheduled refresh or use persistent storage so live JSON data stays current |

---

## 10. Implementation Phases

- **Phase 0:** Project setup and environment configuration.
- **Phase 1:** Implement automated extraction and validation from the five Groww URLs (`data/funds_url.txt`) using Axios and Cheerio.
- **Phase 2:** Build the daily scheduler (cron job) to fetch fresh data every day and persist verified records directly into structured JSON.
- **Phase 3:** Implement startup refresh, retrieval timestamp tracking, and fallback/validation checks on the JSON store.
- **Phase 4:** Implement document preparation, chunking, and metadata management.
- **Phase 5:** Generate embeddings and implement the vector retrieval system.
- **Phase 6:** Implement hybrid retrieval and fund-specific filtering.
- **Phase 7:** Integrate Groq for natural-language answer generation.
- **Phase 8:** Implement financial guardrails, source citations, and answer verification.
- **Phase 9:** Develop the React frontend and chatbot interface.
- **Phase 10:** Testing, validation, and performance optimization.
- **Phase 11:** Deploy the application on Render.

---

## 11. Definition of Done

- All five Groww mutual fund pages from `data/funds_url.txt` are automatically fetched and refreshed daily by the scheduler into the validated JSON store.
- The application retrieves accurate information from the correct fund.
- Users can ask natural-language questions and receive understandable answers.
- Fund comparisons work using available dataset information.
- Every factual answer includes its source link and retrieval date.
- Missing information is handled without hallucination (*"Not available on the fund page."*).
- All responses include *"Not investment advice."*
- Buying, selling, and holding recommendations are prevented.
- Questions outside the five loaded funds are declined.
- At least **25 test questions** pass, including missing-data, comparison, off-topic, and prompt-injection tests.
- The application is deployed and accessible through a public URL.
- The application responds reliably within the target response time under normal operating conditions.
