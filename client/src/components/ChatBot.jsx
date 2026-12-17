import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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

function renderInlineBold(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAnswer({ text }) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Markdown table block
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      const parsedRows = tableLines
        .filter((l) => !/^\|[\s:-]+\|$/.test(l.replace(/\|/g, '|').replace(/[^|:\-\s]/g, '') ? l : '') && !/^[\s|:-]+$/.test(l))
        .map((l) =>
          l
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim())
        );

      if (parsedRows.length > 0) {
        const [header, ...bodyRows] = parsedRows;
        blocks.push(
          <div key={`tbl-${i}`} className="overflow-x-auto my-2 rounded-xl border border-outline-variant">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  {header.map((cell, cIdx) => (
                    <th key={cIdx} className="px-3 py-2 font-semibold text-on-surface">
                      {renderInlineBold(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant bg-surface-container-lowest/60">
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-surface-container-low/40">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-on-surface-variant">
                        {renderInlineBold(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Bullet list block
    if (/^[-*•]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="flex flex-col gap-1.5 my-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-sm text-on-surface-variant">
              <span className="w-1.5 h-1.5 rounded-full bg-deep-emerald mt-2 shrink-0" />
              <span className="leading-relaxed">{renderInlineBold(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Heading or standalone bold title line
    if (/^#{1,3}\s+/.test(line) || (/^\*\*[^*]+\*\*$/.test(line) && line.length < 100)) {
      const headingText = line.replace(/^#{1,3}\s+/, '').replace(/^\*\*|\*\*$/g, '');
      blocks.push(
        <h4 key={`h-${i}`} className="font-headline text-sm font-semibold text-on-surface mt-1">
          {headingText}
        </h4>
      );
      i += 1;
      continue;
    }

    // Standard paragraph
    blocks.push(
      <p key={`p-${i}`} className="text-sm text-on-surface-variant leading-relaxed">
        {renderInlineBold(line)}
      </p>
    );
    i += 1;
  }

  return <div className="flex flex-col gap-2">{blocks}</div>;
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
      {/* Left Rail: FactBot Identity & 4 Example Prompts (shown below chat on mobile) */}
      <aside className="order-2 lg:order-1 lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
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
              Answers strictly from Groww pages
            </p>
          </div>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 border border-outline-variant">
          <p className="font-body text-sm text-on-surface text-pretty">
            Hi! I’m FactBot. Pick a starter question below or ask your own about any of the loaded
            mutual funds. I’ll cite the exact Groww source.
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

      {/* Right Workspace: Structured Answer Cards + Sticky Composer (shown first on mobile) */}
      <div className="order-1 lg:order-2 lg:col-span-8 bg-surface-container-low border border-outline-variant rounded-2xl flex flex-col overflow-hidden">
        <div className="bg-surface-container-lowest border-b border-outline-variant px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-deep-emerald inline-block" aria-hidden="true" />
            <span className="font-title text-base font-semibold text-on-surface">FactBot Studio</span>
          </div>
          <span className="font-mono text-xs text-on-surface-variant tabular-nums">
            Groww Sources Active
          </span>
        </div>

        <div className="p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 min-h-[300px] max-h-[58dvh] overflow-y-auto">
          {messages.length === 0 && (
            <div className="my-auto text-center py-8 px-4 flex flex-col items-center gap-3">
              <FactBotAvatar size="md" />
              <p className="font-headline text-base font-semibold text-on-surface">
                Ask any factual question about the loaded funds
              </p>
              <p className="font-body text-sm text-on-surface-variant max-w-md">
                Click one of the 4 example questions on the left or type your own below. Every
                answer includes its Groww source link and retrieval date.
              </p>
            </div>
          )}

          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              if (msg.type === 'user') {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className="self-end bg-secondary text-on-secondary rounded-2xl px-5 py-3 max-w-lg"
                  >
                    <p className="font-body text-sm">{msg.text}</p>
                  </motion.div>
                );
              }

              if (msg.type === 'error') {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-error-container text-on-error-container border border-error/20 rounded-2xl p-4 font-body text-sm"
                  >
                    {msg.text}
                  </motion.div>
                );
              }

              const { status, funds = [], answer, freshnessNotice } = msg.data;
              const isDeclined = status === 'declined';

              return (
                <motion.article
                  key={msg.id}
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4 shadow-xs"
                >
                <header className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <FactBotAvatar size="sm" />
                    <span className="font-label text-sm font-semibold text-on-surface">FactBot</span>
                    {funds.length > 0 ? (
                      <>
                        {funds.slice(0, 4).map((f) => (
                          <span
                            key={f.id}
                            className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-[11px] font-semibold"
                          >
                            {f.name}
                          </span>
                        ))}
                        {funds.length > 4 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-[11px] font-semibold">
                            +{funds.length - 4} more
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-[11px] font-semibold">
                        {isDeclined ? 'Scope / Safety Notice' : 'Verified Funds'}
                      </span>
                    )}
                  </div>
                </header>

                <FormattedAnswer text={answer} />

                {freshnessNotice && (
                  <p className="px-3 py-2 rounded-lg bg-warning-container text-on-warning-container font-label text-xs">
                    {freshnessNotice}
                  </p>
                )}

                {funds.length > 0 && (
                  <footer className="pt-2.5 border-t border-outline-variant flex flex-wrap items-center gap-x-3 gap-y-1">
                    {funds.map((f) => (
                      <a
                        key={f.id}
                        href={f.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-label font-medium text-emerald-300 underline decoration-emerald-400/50 hover:text-emerald-200"
                      >
                        <span>
                          {funds.length > 1
                            ? f.name.replace(' Direct Growth', '').replace(' Direct Plan Growth', '')
                            : 'Source: Groww'}
                        </span>
                        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                          open_in_new
                        </span>
                      </a>
                    ))}
                  </footer>
                )}
                </motion.article>
              );
            })}
          </AnimatePresence>

          {isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 bg-surface-container-lowest border border-outline-variant rounded-2xl p-4"
            >
              <FactBotAvatar size="sm" />
              <span className="font-body text-sm text-on-surface-variant flex items-center gap-2">
                Searching verified Groww records
                <span className="inline-flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-deep-emerald animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-deep-emerald animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-deep-emerald animate-bounce [animation-delay:300ms]" />
                </span>
              </span>
            </motion.div>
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
