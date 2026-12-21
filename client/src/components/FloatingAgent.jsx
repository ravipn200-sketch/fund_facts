import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { askAgent } from '../api/client.js';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.js';
import { FactBotAvatar } from './FactBotAvatar.jsx';

export function FloatingAgent({ messages = [], setMessages, onSelectFund, onOpenStudio }) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const {
    language,
    setLanguage,
    activeLanguage,
    languages,
    hasMatchingVoice,
    isSpeechSupported,
    isSynthesisSupported,
    isListening,
    isSpeaking,
    autoSpeak,
    setAutoSpeak,
    voiceError,
    liveTranscript,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  } = useVoiceAssistant({ defaultAutoSpeak: true });

  function buildHistory(currentMessages) {
    return currentMessages
      .filter((m) => m.type === 'user' || (m.type === 'bot' && m.data?.answer))
      .slice(-10)
      .map((m) => ({
        role: m.type === 'user' ? 'user' : 'assistant',
        content: m.type === 'user' ? m.text : m.data.answer,
      }));
  }

  async function submitQuestion(rawQuestion, { fromVoice = false } = {}) {
    const question = rawQuestion.trim();
    if (!question || isLoading) return;

    setIsOpen(true);
    const history = buildHistory(messages);
    setMessages((prev) => [...prev, { id: `${Date.now()}-q`, type: 'user', text: question }]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await askAgent(question, history, language);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          type: 'bot',
          data: result,
        },
      ]);

      if ((fromVoice || autoSpeak) && result.answer) {
        speak(result.answer, result.language || language);
      }

      if (result.status === 'answered' && Array.isArray(result.funds) && result.funds.length === 1) {
        onSelectFund?.(result.funds[0].id);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          type: 'error',
          text: err.message || 'Unable to reach FundFacts Agent.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleVoiceClick() {
    if (isListening) {
      stopListening();
      return;
    }
    setIsOpen(true);
    startListening({
      onFinalTranscript: (spokenText) => {
        setInput(spokenText);
        submitQuestion(spokenText, { fromVoice: true });
      },
    });
  }

  const latestBotMsg = [...messages].reverse().find((m) => m.type === 'bot' || m.type === 'error');

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-3">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="w-[calc(100vw-2rem)] sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between gap-2 bg-surface-container-low">
              <div className="flex items-center gap-2">
                <FactBotAvatar size="sm" />
              <div className="flex flex-col">
                <span className="font-label text-xs font-semibold text-on-surface">
                  FactBot Voice Agent
                </span>
                <span className="font-mono text-[10px] text-on-surface-variant">
                  {activeLanguage.nativeLabel} · DB + Live Links
                </span>
              </div>
              </div>
              <div className="flex items-center gap-1.5">
                {isSynthesisSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      if (autoSpeak) stopSpeaking();
                      setAutoSpeak((v) => !v);
                    }}
                    title={autoSpeak ? 'Mute auto-speak' : 'Enable auto-speak'}
                    className="p-1.5 rounded-lg border border-outline-variant hover:border-primary text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      {autoSpeak ? 'volume_up' : 'volume_off'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenStudio}
                  title="Open full FactBot Studio"
                  className="p-1.5 rounded-lg border border-outline-variant hover:border-primary text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    open_in_full
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close voice assistant"
                  className="p-1.5 rounded-lg border border-outline-variant hover:border-primary text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>

            <div className="px-4 py-2 border-b border-outline-variant bg-surface-container-low/60 flex items-center justify-between gap-2">
              <span className="font-label text-[11px] font-medium text-on-surface-variant">
                Language
              </span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Select voice assistant language"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1 font-label text-[11px] font-semibold text-on-surface focus:border-primary focus:outline-none cursor-pointer"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.short} · {lang.nativeLabel} ({lang.label})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-4 max-h-64 overflow-y-auto flex flex-col gap-3">
              {isListening && (
                <div className="px-3 py-2 rounded-xl bg-error-container text-on-error-container font-body text-xs flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-error animate-ping" />
                  <span>{liveTranscript ? `“${liveTranscript}”` : activeLanguage.listeningText}</span>
                </div>
              )}

              {voiceError && <p className="font-label text-xs text-error">{voiceError}</p>}

              {!hasMatchingVoice && language !== 'en-IN' && (
                <p className="font-label text-[11px] text-on-surface-variant">
                  Note: Your browser may not have a built-in {activeLanguage.label} voice for audio playback, but {activeLanguage.label} text replies and voice input work.
                </p>
              )}

              {isLoading ? (
                <p className="font-body text-xs text-on-surface-variant">
                  Checking database &amp; Groww links...
                </p>
              ) : latestBotMsg ? (
                latestBotMsg.type === 'error' ? (
                  <p className="font-body text-xs text-error">{latestBotMsg.text}</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    <p className="font-body text-xs text-on-surface leading-relaxed whitespace-pre-line">
                      {latestBotMsg.data.answer}
                    </p>
                    {latestBotMsg.data.funds?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {latestBotMsg.data.funds.slice(0, 3).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => onSelectFund?.(f.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-[11px] font-semibold cursor-pointer"
                          >
                            <span>{f.name}</span>
                            <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                              open_in_new
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {isSpeaking && (
                      <button
                        type="button"
                        onClick={stopSpeaking}
                        className="self-start px-2.5 py-1 rounded-lg border border-outline-variant font-label text-[11px] text-on-surface-variant hover:text-on-surface cursor-pointer"
                      >
                        Stop Speaking
                      </button>
                    )}
                  </div>
                )
              ) : (
                <p className="font-body text-xs text-on-surface-variant">
                  Ask anything about this project, the fund database, or speak a fund name to open it
                  directly.
                </p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(input);
              }}
              className="p-3 border-t border-outline-variant bg-surface-container-low flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                disabled={isLoading}
                onChange={(e) => setInput(e.target.value)}
                placeholder={activeLanguage.placeholder}
                className="flex-1 rounded-xl border border-outline-variant bg-surface px-3 py-2 font-body text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={isLoading || !isSpeechSupported}
                onClick={handleVoiceClick}
                aria-label={isListening ? 'Stop listening' : 'Speak question'}
                className={`p-2 rounded-xl border cursor-pointer disabled:opacity-40 ${
                  isListening
                    ? 'bg-error text-on-error border-error animate-pulse'
                    : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {isListening ? 'mic_off' : 'mic'}
                </span>
              </button>
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Send question"
                className="p-2 rounded-xl bg-primary text-on-primary cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  send
                </span>
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 sm:pl-2 sm:pr-4 sm:py-2 rounded-full bg-surface-container-lowest border border-primary/40 shadow-lg hover:shadow-xl hover:border-primary transition-all cursor-pointer"
          aria-label="Toggle FactBot Voice Agent"
        >
          <FactBotAvatar size="sm" />
          <span className="font-label text-xs sm:text-sm font-semibold text-on-surface">
            Ask Agent
          </span>
        </button>
      </div>
    </div>
  );
}
