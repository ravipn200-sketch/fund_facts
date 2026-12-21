import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_VOICE_LANGUAGE,
  VOICE_LANGUAGES,
  getLanguageByCode,
} from '../utils/languages.js';

const STORAGE_KEY = 'fundfacts_voice_lang';
const SYNC_EVENT = 'fundfacts-voice-lang-change';

function stripMarkdownForSpeech(text) {
  return String(text || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/[*_`#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readStoredLanguage() {
  if (typeof window === 'undefined') return DEFAULT_VOICE_LANGUAGE;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && VOICE_LANGUAGES.some((l) => l.code === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_VOICE_LANGUAGE;
}

function pickVoiceForLanguage(voices, langCode) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const langConfig = getLanguageByCode(langCode);
  const target = langConfig.code.toLowerCase();
  const prefix = langConfig.ttsPrefix.toLowerCase();

  // 1. Exact locale match (e.g. kn-IN, hi-IN, ta-IN, te-IN, ml-IN, en-IN)
  const exact = voices.find((v) => v.lang?.toLowerCase() === target);
  if (exact) return exact;

  // 2. Language prefix match (e.g. kn, hi-*, ta-*)
  const byPrefix = voices.find((v) => {
    const vLang = v.lang?.toLowerCase() || '';
    return vLang === prefix || vLang.startsWith(`${prefix}-`) || vLang.startsWith(`${prefix}_`);
  });
  if (byPrefix) return byPrefix;

  // 3. Name hint match (some browsers list voices like "Google हिन्दी" or "Microsoft Valluvar - Tamil")
  const byName = voices.find((v) => {
    const vName = v.name?.toLowerCase() || '';
    return (
      vName.includes(langConfig.label.toLowerCase()) ||
      vName.includes(langConfig.nativeLabel.toLowerCase())
    );
  });
  if (byName) return byName;

  return null;
}

/**
 * Browser-native multilingual Voice Assistant hook using Web Speech API
 * (SpeechRecognition + SpeechSynthesis) for English, Kannada, Hindi, Tamil, Telugu, and Malayalam.
 */
export function useVoiceAssistant({ defaultAutoSpeak = true } = {}) {
  const SpeechRecognitionApi =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSpeechSupported = Boolean(SpeechRecognitionApi);
  const isSynthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [language, setLanguageState] = useState(readStoredLanguage);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(defaultAutoSpeak);
  const [voiceError, setVoiceError] = useState(null);
  const [liveTranscript, setLiveTranscript] = useState('');

  const recognitionRef = useRef(null);

  const setLanguage = useCallback((nextCode) => {
    const valid = getLanguageByCode(nextCode).code;
    setLanguageState(valid);
    setVoiceError(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, valid);
      } catch {
        // Ignore storage write errors
      }
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: valid }));
    }
  }, []);

  // Keep language synced across FloatingAgent and ChatBot Studio
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleSync = (event) => {
      if (event.detail && VOICE_LANGUAGES.some((l) => l.code === event.detail)) {
        setLanguageState(event.detail);
      }
    };
    window.addEventListener(SYNC_EVENT, handleSync);
    return () => window.removeEventListener(SYNC_EVENT, handleSync);
  }, []);

  // Load browser SpeechSynthesis voices (Chrome loads them asynchronously)
  useEffect(() => {
    if (!isSynthesisSupported) return undefined;
    const loadVoices = () => {
      setAvailableVoices(window.speechSynthesis.getVoices() || []);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isSynthesisSupported]);

  const activeLanguage = useMemo(() => getLanguageByCode(language), [language]);

  const matchedVoice = useMemo(
    () => pickVoiceForLanguage(availableVoices, language),
    [availableVoices, language]
  );

  const hasMatchingVoice = Boolean(matchedVoice);

  const stopSpeaking = useCallback(() => {
    if (!isSynthesisSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [isSynthesisSupported]);

  const speak = useCallback(
    (text, langOverride) => {
      if (!isSynthesisSupported) return;
      const clean = stripMarkdownForSpeech(text);
      if (!clean) return;

      const targetLang = langOverride || language;
      const voice = pickVoiceForLanguage(
        window.speechSynthesis.getVoices() || availableVoices,
        targetLang
      );

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = voice?.lang || targetLang;
      if (voice) {
        utterance.voice = voice;
      }
      utterance.rate = targetLang === 'en-IN' ? 1.02 : 0.96;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [availableVoices, isSynthesisSupported, language]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if already stopped
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    ({ onFinalTranscript, langOverride } = {}) => {
      if (!SpeechRecognitionApi) {
        setVoiceError('Voice input is not supported in this browser. Try Chrome or Edge.');
        return;
      }

      const targetLang = langOverride || language;
      stopSpeaking();
      setVoiceError(null);
      setLiveTranscript('');

      const recognition = new SpeechRecognitionApi();
      recognition.lang = targetLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let finalText = '';

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += `${piece} `;
          } else {
            interim += piece;
          }
        }
        setLiveTranscript((finalText || interim).trim());
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'language-not-supported') {
          const label = getLanguageByCode(targetLang).label;
          setVoiceError(`${label} voice recognition is not supported on this device/browser.`);
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceError(`Voice error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const cleaned = finalText.trim();
        if (cleaned && typeof onFinalTranscript === 'function') {
          onFinalTranscript(cleaned);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch (err) {
        setIsListening(false);
        setVoiceError(err.message || 'Could not start microphone.');
      }
    },
    [SpeechRecognitionApi, language, stopSpeaking]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    language,
    setLanguage,
    activeLanguage,
    languages: VOICE_LANGUAGES,
    availableVoices,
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
  };
}
