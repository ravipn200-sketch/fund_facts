import React, { useState } from 'react';
import { askChat } from '../api/client.js';
import { FactBotAvatar } from './FactBotAvatar.jsx';

const EXAMPLE_PROMPTS = [
  'What is the NAV of HDFC Mid Cap Fund?',
  'Compare the expense ratios of all five funds.',
  'Who is the fund manager of HDFC Defence Fund?',
  'Explain the exit load of HDFC Short Term Fund.',
];

function formatShortDate(iso) {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ChatBot({ fundCount = 5, messages = [], setMessages }) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function submitQuestion(rawQuestion) {
    const question = rawQuestion.trim();
    if (!question || isLoading) return;

    setMessages((prev) => [...prev, { id: `${Date.now()}-q`, type: 'user', text: question }]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await askChat(question);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          type: 'bot',
          data: result,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          type: 'error',
          text: err.message || 'Unable to reach FundFacts backend. Please try again.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitQuestion(input);
  }

  return (
    <section
      id="factbot"
      aria-labelledby="factbot-heading"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* Left Rail: FactBot Identity & 4 Example Prompts */}
      <aside className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <FactBotAvatar size="md" showStatus />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <h2 id="factbot-heading" className="font-headline text-xl font-semibold text-on-surface">
                FactBot
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-[11px] font-semibold">
                Source-Locked
              </span>
            </div>
            <p className="font-body text-sm text-on-surface-variant">
              Answers strictly from 5 Groww pages
            </p>
          </div>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 border border-outline-variant">
          <p className="font-body text-sm text-on-surface text-pretty">
            Hi! I’m FactBot. Pick a starter question below or ask your own about any of the five
            HDFC mutual funds. I’ll cite the exact Groww source and date.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <span className="font-label text-xs font-medium text-on-surface-variant">
            Try asking FactBot
          </span>
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => submitQuestion(prompt)}
              className="text-left bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 flex items-center justify-between gap-2 transition-colors hover:border-primary hover:bg-primary-container disabled:opacity-50 cursor-pointer"
            >
              <span className="font-label text-sm font-semibold text-on-surface">{prompt}</span>
              <span
                className="material-symbols-outlined text-base text-on-primary-container shrink-0"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* Right Workspace: Structured Answer Cards + Sticky Composer */}
      <div className="lg:col-span-8 bg-surface-container-low border border-outline-variant rounded-2xl flex flex-col overflow-hidden">
        <div className="bg-surface-container-lowest border-b border-outline-variant px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-deep-emerald inline-block" aria-hidden="true" />
            <span className="font-title text-base font-semibold text-on-surface">FactBot Studio</span>
          </div>
          <span className="font-mono text-xs text-on-surface-variant tabular-nums">
            {fundCount}/5 Groww Sources Active
          </span>
        </div>

        <div className="p-6 flex flex-col gap-5 min-h-[380px] max-h-[560px] overflow-y-auto">
          {messages.length === 0 && (
            <div className="my-auto text-center py-8 px-4 flex flex-col items-center gap-3">
              <FactBotAvatar size="md" />
              <p className="font-headline text-base font-semibold text-on-surface">
                Ask any factual question about the 5 loaded HDFC funds
              </p>
              <p className="font-body text-sm text-on-surface-variant max-w-md">
                Click one of the 4 example questions on the left or type your own below. Every
                answer includes its Groww source link and retrieval date.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.type === 'user') {
              return (
                <div
                  key={msg.id}
                  className="self-end bg-secondary text-on-secondary rounded-2xl px-5 py-3 max-w-lg"
                >
                  <p className="font-body text-sm">{msg.text}</p>
                </div>
              );
            }

            if (msg.type === 'error') {
              return (
                <div
                  key={msg.id}
                  className="bg-error-container text-on-error-container border border-error/20 rounded-2xl p-4 font-body text-sm"
                >
                  {msg.text}
                </div>
              );
            }

            const { status, funds = [], answer, freshnessNotice, disclaimer } = msg.data;
            const isDeclined = status === 'declined';

            return (
              <article
                key={msg.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4 shadow-xs"
              >
                <header className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <FactBotAvatar size="sm" />
                    <span className="font-label text-sm font-semibold text-on-surface">FactBot</span>
                    {funds.length > 0 ? (
                      funds.map((f) => (
                        <span
                          key={f.id}
                          className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-[11px] font-semibold"
                        >
                          {f.name}
                        </span>
                      ))
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-[11px] font-semibold">
                        {isDeclined ? 'Scope / Safety Notice' : '5 Verified Funds'}
                      </span>
                    )}
                  </div>
                </header>

                <div className="font-body text-sm text-on-surface-variant whitespace-pre-line leading-relaxed">
                  {answer}
                </div>

                {freshnessNotice && (
                  <p className="px-3 py-2 rounded-lg bg-warning-container text-on-warning-container font-label text-xs">
                    {freshnessNotice}
                  </p>
                )}

                <footer className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-4">
                    {funds.map((f) => (
                      <div key={f.id} className="flex flex-wrap items-center gap-3">
                        <a
                          href={f.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-label text-xs font-medium text-on-primary-container hover:underline"
                        >
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            open_in_new
                          </span>
                          Source: {funds.length > 1 ? f.name.replace(' Direct Growth', '').replace(' Direct Plan Growth', '') : 'Groww'}
                        </a>
                        <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                          Retrieved: {formatShortDate(f.retrievalDate)}
                        </span>
                        {f.dataDate && (
                          <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                            Data as of: {f.dataDate}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-[11px] font-semibold">
                    {disclaimer || 'Not investment advice.'}
                  </span>
                </footer>
              </article>
            );
          })}

          {isLoading && (
            <div className="flex items-center gap-3 bg-surface-container-lowest border border-outline-variant rounded-2xl p-4">
              <FactBotAvatar size="sm" />
              <span className="font-body text-sm text-on-surface-variant">
                Searching verified Groww records...
              </span>
            </div>
          )}
        </div>

        {/* Sticky Bottom Composer */}
        <form
          onSubmit={handleSubmit}
          className="bg-surface-container-lowest border-t border-outline-variant p-4 flex flex-col gap-1.5"
        >
          <div className="flex items-center gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Ask FactBot about the 5 verified HDFC mutual funds
            </label>
            <input
              id="chat-input"
              type="text"
              maxLength={2000}
              disabled={isLoading}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about NAV, expense ratio, exit load, or fund manager..."
              className="flex-1 rounded-xl border border-outline-variant bg-surface px-4 py-2.5 font-body text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label text-sm font-semibold transition-colors hover:bg-on-primary-container disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                send
              </span>
              <span>{isLoading ? 'Asking...' : 'Ask FactBot'}</span>
            </button>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="font-label text-[11px] text-on-surface-variant">
              Strictly sourced from 5 verified Groww pages
            </span>
            <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
              {input.length}/2000
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
