export const SUPPORTED_LANGUAGES = [
  { code: 'en-IN', short: 'en', name: 'English', nativeName: 'English' },
  { code: 'kn-IN', short: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'hi-IN', short: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'ta-IN', short: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te-IN', short: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'ml-IN', short: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' },
];

export function resolveLanguage(input) {
  const normalized = String(input || '').trim().toLowerCase();
  if (!normalized) return SUPPORTED_LANGUAGES[0];

  const found = SUPPORTED_LANGUAGES.find(
    (lang) =>
      lang.code.toLowerCase() === normalized ||
      lang.short === normalized ||
      lang.name.toLowerCase() === normalized
  );

  return found || SUPPORTED_LANGUAGES[0];
}

export function buildLanguageInstruction(languageInput) {
  const lang = resolveLanguage(languageInput);

  if (lang.code === 'en-IN') {
    return `LANGUAGE & MULTILINGUAL SUPPORT:
- You support English, Kannada (ಕನ್ನಡ), Hindi (हिन्दी), Tamil (தமிழ்), Telugu (తెలుగు), and Malayalam (മലയാളം).
- Default response language: English.
- However, if the user writes or speaks in Kannada, Hindi, Tamil, Telugu, or Malayalam (in native script or transliterated), understand their intent, pass English search terms to tools so database lookups match accurately, and reply clearly in the same language the user used.`;
  }

  return `LANGUAGE & MULTILINGUAL SUPPORT:
- Selected user language: ${lang.name} (${lang.nativeName}, locale ${lang.code}).
- Understand the user's question whether it is written in ${lang.name} script, transliterated in Latin letters, English, or a mix of ${lang.name} and English.
- IMPORTANT: When calling tools (\`query_funds_database\`, \`get_fund_details\`, \`search_holdings_and_sectors\`, \`list_database_links\`, \`fetch_live_fund_link\`), translate fund names, categories, companies, and search keywords into English so they match the database records.
- Write your final answer clearly, naturally, and concisely in **${lang.name} (${lang.nativeName})** script.
- Keep exact numeric values, dates, currency symbols (₹), percentages (%), Groww URLs, and official mutual fund / stock names accurate (you may keep official fund names in English if clearer).
- Use beginner-friendly language and include a brief equivalent of "Not investment advice." in ${lang.name} if appropriate.`;
}
