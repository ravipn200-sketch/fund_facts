const API_BASE = '/api';

async function requestJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.answer || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchFunds() {
  return requestJson('/funds');
}

export function fetchFundById(id) {
  return requestJson(`/funds/${encodeURIComponent(id)}`);
}

export function fetchComparison(fundIds = []) {
  const query = fundIds.length > 0 ? `?funds=${encodeURIComponent(fundIds.join(','))}` : '';
  return requestJson(`/compare${query}`);
}

export function askChat(question, language = 'en-IN') {
  return requestJson('/chat', {
    method: 'POST',
    body: JSON.stringify({ question, language }),
  });
}

export function askAgent(question, history = [], language = 'en-IN') {
  return requestJson('/agent', {
    method: 'POST',
    body: JSON.stringify({ question, history, language }),
  });
}
