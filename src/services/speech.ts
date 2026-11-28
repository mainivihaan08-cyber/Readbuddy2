/**
 * Speech Service: Web Speech API for Recognition & Synthesis
 */

import { AppLanguage, LessonMode } from '../types';

// SpeechRecognition type declarations
interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onaudioend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
}

export interface SpeechDiagnosticEvent {
  type:
    | 'onstart'
    | 'onaudiostart'
    | 'onspeechstart'
    | 'onresult'
    | 'onspeechend'
    | 'onaudioend'
    | 'onend'
    | 'onerror';
  timestamp: number;
  details?: {
    isFinal?: boolean;
    interimText?: string;
    finalText?: string;
    fullTranscript?: string;
    confidence?: number;
    alternatives?: string[];
    errorCode?: string;
    errorMessage?: string;
  };
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  item: (index: number) => SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item: (index: number) => SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

/**
 * Check if SpeechRecognition is supported
 */
export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Friendly explanation for Web Speech errors
 */
export function getFriendlySpeechErrorMessage(
  errorCode: string | null,
  language: AppLanguage
): string {
  if (!errorCode) {
    return language === 'en'
      ? "No speech was detected. Please speak closer to the microphone and try again!"
      : "कोई आवाज़ नहीं मिली। कृपया माइक के पास आकर स्पष्ट बोलें!";
  }

  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return language === 'en'
        ? "Microphone permission denied. Please allow microphone access in your browser site settings."
        : "माइक की अनुमति अस्वीकृत है। कृपया ब्राउज़र में माइक की अनुमति दें।";
    case 'no-speech':
      return language === 'en'
        ? "No speech detected. Please speak clearly near the phone microphone."
        : "कोई आवाज़ नहीं मिली। कृपया फोन के माइक के पास आकर स्पष्ट आवाज़ में बोलें।";
    case 'audio-capture':
      return language === 'en'
        ? "Microphone is not available or being used by another application. Please check your mic."
        : "माइक उपलब्ध नहीं है या किसी अन्य ऐप द्वारा उपयोग में है। कृपया अपना माइक जाँचें।";
    case 'network':
      return language === 'en'
        ? "No internet connection. Speech recognition requires network connectivity on this device."
        : "इंटरनेट कनेक्शन नहीं है। इस डिवाइस पर आवाज़ पहचान के लिए इंटरनेट आवश्यक है।";
    case 'aborted':
      return language === 'en'
        ? "Listening was cancelled. Tap the mic to try again."
        : "आवाज़ सुनना रुक गया। पुनः प्रयास करने के लिए माइक दबाएँ।";
    default:
      return language === 'en'
        ? `Speech recognition error (${errorCode}). Please check your microphone and try again.`
        : `आवाज़ पहचान में त्रुटि (${errorCode})। कृपया माइक जाँचें और पुनः प्रयास करें।`;
  }
}

/**
 * Speech Recognition Controller
 */
export type RecognitionState =
  | 'IDLE'
  | 'LISTENING'
  | 'SPEECH_DETECTED'
  | 'WAITING_FOR_SILENCE'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'ERROR';

export interface SpeechStartOptions {
  mode?: LessonMode | 'word' | 'two-words' | 'line' | 'paragraph' | 'drill' | 'test';
  continuous?: boolean;
  interimResults?: boolean;
  silenceTimeoutMs?: number;
  initialListenTimeoutMs?: number;
  onTranscript?: (transcript: string, isFinal: boolean) => void;
  onError?: (err: string) => void;
  onStateChange?: (state: RecognitionState, active: boolean) => void;
  onDiagnostic?: (event: SpeechDiagnosticEvent) => void;
  onSilence?: () => void;
}

/**
 * Helper to append newly transcribed text to an existing base transcript without
 * duplicate overlap (e.g. if the speech engine re-emits a word or suffix/prefix overlap occurs).
 */
export function appendWithoutDuplicateOverlap(base: string, addition: string): string {
  const b = (base || '').trim();
  const a = (addition || '').trim();
  if (!b) return a;
  if (!a) return b;

  const baseWords = b.split(/\s+/);
  const addWords = a.split(/\s+/);

  // Check for the longest matching word-overlap between the end of baseWords and the start of addWords
  const maxOverlap = Math.min(baseWords.length, addWords.length);
  let overlapLength = 0;

  for (let len = maxOverlap; len >= 1; len--) {
    let match = true;
    for (let k = 0; k < len; k++) {
      const bw = baseWords[baseWords.length - len + k]
        .toLowerCase()
        .replace(/[^\w\s\u0900-\u097F]/g, '');
      const aw = addWords[k]
        .toLowerCase()
        .replace(/[^\w\s\u0900-\u097F]/g, '');
      if (bw !== aw) {
        match = false;
        break;
      }
    }
    if (match) {
      overlapLength = len;
      break;
    }
  }

  if (overlapLength > 0) {
    const remainingAdd = addWords.slice(overlapLength).join(' ');
    return remainingAdd ? `${b} ${remainingAdd}` : b;
  }

  return `${b} ${a}`;
}

/**
 * Speech Recognition Controller
 */
export class SpeechRecognizer {
  private recognition: SpeechRecognitionInstance | null = null;
  private shouldBeListening = false;
  private isListening = false;
  private state: RecognitionState = 'IDLE';
  private speechDetected = false;

  // Distinct transcript states (Requirement 4)
  private finalTranscript = '';
  private interimTranscript = '';
  private lastProcessedFinalIndex = -1;
  private latestCombinedTranscript = '';
  private totalResultsReceived = 0;
  private lastErrorCode: string | null = null;

  private onTranscriptCallback: ((transcript: string, isFinal: boolean) => void) | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;
  private onStateChangeCallback: ((state: RecognitionState, active: boolean) => void) | null = null;
  private onDiagnosticCallback: ((event: SpeechDiagnosticEvent) => void) | null = null;
  private onSilenceCallback: (() => void) | null = null;

  private currentLanguage: AppLanguage = 'en';
  private mode: LessonMode | 'word' | 'two-words' | 'line' | 'paragraph' | 'drill' | 'test' = 'word';
  private restartTimeout: ReturnType<typeof setTimeout> | null = null;
  private initialListenTimeout: ReturnType<typeof setTimeout> | null = null;
  private silenceTimeout: ReturnType<typeof setTimeout> | null = null;
  private silenceDurationMs = 2000;
  private initialListenDurationMs = 10000;
  private retryCount = 0;

  constructor(
    lang: AppLanguage = 'en',
    mode: LessonMode | 'word' | 'two-words' | 'line' | 'paragraph' | 'drill' | 'test' = 'word'
  ) {
    this.currentLanguage = lang;
    this.mode = mode;
    this.initRecognition();
  }

  private isContinuousMode(): boolean {
    return this.mode === 'line' || this.mode === 'paragraph';
  }

  public setMode(mode: LessonMode | 'word' | 'two-words' | 'line' | 'paragraph' | 'drill' | 'test') {
    this.mode = mode;
    if (this.recognition) {
      const isContinuous = this.isContinuousMode();
      this.recognition.continuous = isContinuous;
      this.recognition.interimResults = isContinuous;
    }
  }

  private setState(newState: RecognitionState) {
    this.state = newState;
    this.onStateChangeCallback?.(newState, this.isListening || this.shouldBeListening);
  }

  private clearTimers() {
    if (this.initialListenTimeout) {
      clearTimeout(this.initialListenTimeout);
      this.initialListenTimeout = null;
    }
    if (this.silenceTimeout) {
      clearTimeout(this.silenceTimeout);
      this.silenceTimeout = null;
    }
    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }
  }

  private handleSpeechActivity() {
    if (!this.speechDetected) {
      this.speechDetected = true;
      this.setState('SPEECH_DETECTED');
      if (this.initialListenTimeout) {
        clearTimeout(this.initialListenTimeout);
        this.initialListenTimeout = null;
      }
      console.log('[Speech] SPEECH ACTIVITY CONFIRMED');
    }

    // Reset silence timer
    if (this.silenceTimeout) {
      clearTimeout(this.silenceTimeout);
      this.silenceTimeout = null;
    }

    if (this.silenceDurationMs > 0 && this.shouldBeListening) {
      console.log(`[Speech] SILENCE TIMER RESET (${this.silenceDurationMs}ms)`);
      this.silenceTimeout = setTimeout(() => {
        if (this.shouldBeListening && (this.speechDetected || this.latestCombinedTranscript.trim())) {
          console.log('[Speech] SILENCE TIMER EXPIRED — Finalizing utterance:', this.latestCombinedTranscript);
          this.setState('WAITING_FOR_SILENCE');
          this.onSilenceCallback?.();
        }
      }, this.silenceDurationMs);
    }
  }

  private initRecognition() {
    if (!isSpeechRecognitionSupported()) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      this.recognition = new SpeechRec();
      const isContinuous = this.isContinuousMode();
      this.recognition.continuous = isContinuous;
      this.recognition.interimResults = isContinuous;
      this.recognition.maxAlternatives = 3;
      this.recognition.lang = this.currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';

      this.recognition.onstart = () => {
        this.isListening = true;
        this.retryCount = 0;
        console.log(`[Speech] START (lang: ${this.recognition?.lang}, continuous: ${this.recognition?.continuous})`);
        this.setState(this.speechDetected ? 'SPEECH_DETECTED' : 'LISTENING');
        this.onDiagnosticCallback?.({
          type: 'onstart',
          timestamp: Date.now(),
        });
      };

      this.recognition.onaudiostart = () => {
        console.log('[Speech] AUDIO START');
        this.onDiagnosticCallback?.({
          type: 'onaudiostart',
          timestamp: Date.now(),
        });
      };

      this.recognition.onspeechstart = () => {
        console.log('[Speech] SPEECH START');
        this.handleSpeechActivity();
        this.onDiagnosticCallback?.({
          type: 'onspeechstart',
          timestamp: Date.now(),
        });
      };

      this.recognition.onspeechend = () => {
        console.log('[Speech] SPEECH END');
        this.onDiagnosticCallback?.({
          type: 'onspeechend',
          timestamp: Date.now(),
        });
      };

      this.recognition.onaudioend = () => {
        console.log('[Speech] AUDIO END');
        this.onDiagnosticCallback?.({
          type: 'onaudioend',
          timestamp: Date.now(),
        });
      };

      this.recognition.onresult = (event: SpeechRecognitionEvent) => {
        this.totalResultsReceived++;
        this.lastErrorCode = null;

        let interim = '';
        let newlyFinalized = '';
        let confidenceScore = 0.95;
        const alternativesList: string[] = [];

        // Correctly process SpeechRecognitionEvent.results:
        // 1. Iterate through current result set distinguishing isFinal from interim
        // 2. Use resultIndex so previously processed results are not re-processed
        // 3. Track lastProcessedFinalIndex to guarantee each final result is accumulated exactly once
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const result = event.results[i];
          if (!result || !result[0]?.transcript) continue;

          const transcriptPiece = result[0].transcript.trim();
          if (!transcriptPiece) continue;

          if (result.isFinal) {
            if (i > this.lastProcessedFinalIndex) {
              newlyFinalized = appendWithoutDuplicateOverlap(newlyFinalized, transcriptPiece);
              this.lastProcessedFinalIndex = i;
              if (result[0].confidence !== undefined && result[0].confidence > 0) {
                confidenceScore = result[0].confidence;
              }
            }
          } else {
            // Interim results temporarily replace previous interim text
            interim = appendWithoutDuplicateOverlap(interim, transcriptPiece);
          }

          if (i === event.results.length - 1) {
            for (let a = 0; a < result.length; a++) {
              if (result[a]?.transcript) {
                alternativesList.push(result[a].transcript.trim());
              }
            }
          }
        }

        // Commit final results only once, merging without duplicate suffix/prefix words
        if (newlyFinalized) {
          this.finalTranscript = appendWithoutDuplicateOverlap(this.finalTranscript, newlyFinalized);
        }

        // Interim results temporarily replace the previous interim text
        this.interimTranscript = interim;

        // Current display transcript:
        // If interim text is present, combine with finalTranscript without repeating words
        const combined = appendWithoutDuplicateOverlap(this.finalTranscript, this.interimTranscript);
        this.latestCombinedTranscript = combined;

        if (interim) {
          console.log(`[Speech] INTERIM: "${interim}"`);
        }
        if (newlyFinalized) {
          console.log(`[Speech] FINAL (new): "${newlyFinalized}" | ALL FINAL: "${this.finalTranscript}"`);
        }
        console.log(`[Speech] DISPLAY: "${combined}"`);

        if (combined) {
          this.handleSpeechActivity();
        }

        this.onTranscriptCallback?.(combined, !this.interimTranscript && !!this.finalTranscript);

        // Auto-finish when result arrives for non-continuous modes (Single Word, Two Words, Sound Drill, Test mic)
        if (!this.recognition?.continuous && combined.trim().length > 0) {
          console.log('[Speech] Result received in non-continuous mode -> Auto-finishing');
          this.shouldBeListening = false;
          try {
            this.recognition?.stop();
          } catch {}
        }

        this.onDiagnosticCallback?.({
          type: 'onresult',
          timestamp: Date.now(),
          details: {
            isFinal: !this.interimTranscript && !!newlyFinalized,
            interimText: this.interimTranscript,
            finalText: this.finalTranscript,
            fullTranscript: combined,
            confidence: Math.round((confidenceScore || 0.95) * 100),
            alternatives: alternativesList,
          },
        });
      };

      this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        console.log(`[Speech] ERROR: ${event.error} (${event.message || ''})`);

        this.onDiagnosticCallback?.({
          type: 'onerror',
          timestamp: Date.now(),
          details: {
            errorCode: event.error,
            errorMessage: event.message || event.error,
          },
        });

        // If speech was already detected or text exists, do NOT allow transient pause errors to corrupt state
        if (this.speechDetected || this.latestCombinedTranscript.trim().length > 0) {
          if (event.error === 'no-speech' || event.error === 'aborted') {
            return;
          }
        }

        // Fatal errors (e.g. mic permission denied)
        if (
          event.error === 'not-allowed' ||
          event.error === 'service-not-allowed' ||
          event.error === 'audio-capture'
        ) {
          this.clearTimers();
          this.lastErrorCode = event.error;
          this.shouldBeListening = false;
          this.isListening = false;
          this.setState('ERROR');
          this.onErrorCallback?.(event.error);
          return;
        }

        if (event.error === 'no-speech') {
          // If no speech heard yet, let the initial listening timeout handle it cleanly
          return;
        }

        console.warn('SpeechRecognition event error:', event.error);
        this.onErrorCallback?.(event.error);
      };

      this.recognition.onend = () => {
        this.isListening = false;
        console.log(`[Speech] END (shouldBeListening: ${this.shouldBeListening})`);

        this.onDiagnosticCallback?.({
          type: 'onend',
          timestamp: Date.now(),
          details: {
            fullTranscript: this.finalTranscript || this.latestCombinedTranscript,
          },
        });

        // Interim results are transient and must not linger once the session ends
        this.interimTranscript = '';
        this.latestCombinedTranscript = this.finalTranscript;

        // Auto-restart cleanly only if user has not explicitly stopped
        if (this.shouldBeListening) {
          this.lastProcessedFinalIndex = -1;
          if (this.restartTimeout) clearTimeout(this.restartTimeout);
          this.restartTimeout = setTimeout(() => {
            if (this.shouldBeListening) {
              try {
                this.recognition?.start();
              } catch {
                this.retryCount++;
                if (this.retryCount < 15 && this.shouldBeListening) {
                  setTimeout(() => {
                    if (this.shouldBeListening) {
                      try {
                        this.recognition?.start();
                      } catch {}
                    }
                  }, 150);
                }
              }
            }
          }, 50);
        } else {
          this.clearTimers();
          this.setState('IDLE');
        }
      };
    } catch (e) {
      console.warn('Failed to initialize SpeechRecognition:', e);
    }
  }

  public setLanguage(lang: AppLanguage) {
    this.currentLanguage = lang;
    if (this.recognition) {
      this.recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    }
  }

  public getState(): RecognitionState {
    return this.state;
  }

  public getLastErrorCode(): string | null {
    return this.lastErrorCode;
  }

  public getTotalResultsReceived(): number {
    return this.totalResultsReceived;
  }

  public getLatestTranscript(): string {
    return this.latestCombinedTranscript;
  }

  public getFinalTranscript(): string {
    return this.finalTranscript;
  }

  public getInterimTranscript(): string {
    return this.interimTranscript;
  }

  public isSpeechDetected(): boolean {
    return this.speechDetected;
  }

  public start(
    optionsOrTranscriptCb:
      | SpeechStartOptions
      | ((transcript: string, isFinal: boolean) => void),
    onError?: (err: string) => void,
    onStateChange?: (active: boolean) => void,
    onDiagnostic?: (event: SpeechDiagnosticEvent) => void
  ) {
    this.clearTimers();

    if (typeof optionsOrTranscriptCb === 'object' && optionsOrTranscriptCb !== null) {
      const opts = optionsOrTranscriptCb;
      if (opts.mode) {
        this.mode = opts.mode;
      }
      this.onTranscriptCallback = opts.onTranscript || null;
      this.onErrorCallback = opts.onError || null;
      this.onDiagnosticCallback = opts.onDiagnostic || null;
      this.onSilenceCallback = opts.onSilence || null;
      this.silenceDurationMs = opts.silenceTimeoutMs !== undefined ? opts.silenceTimeoutMs : 2000;
      this.initialListenDurationMs =
        opts.initialListenTimeoutMs !== undefined ? opts.initialListenTimeoutMs : 10000;
      if (opts.onStateChange) {
        this.onStateChangeCallback = opts.onStateChange;
      }
    } else {
      this.onTranscriptCallback = optionsOrTranscriptCb;
      this.onErrorCallback = onError || null;
      this.onDiagnosticCallback = onDiagnostic || null;
      this.silenceDurationMs = 2000;
      this.initialListenDurationMs = 10000;
      if (onStateChange) {
        this.onStateChangeCallback = (_state, active) => onStateChange(active);
      }
    }

    const isContinuous =
      typeof optionsOrTranscriptCb === 'object' && optionsOrTranscriptCb?.continuous !== undefined
        ? optionsOrTranscriptCb.continuous
        : this.isContinuousMode();

    this.shouldBeListening = true;
    this.speechDetected = false;
    this.finalTranscript = '';
    this.interimTranscript = '';
    this.lastProcessedFinalIndex = -1;
    this.latestCombinedTranscript = '';
    this.totalResultsReceived = 0;
    this.lastErrorCode = null;
    this.retryCount = 0;
    this.setState('LISTENING');

    // Start initial listening window (10s): only show no-speech if window expires without ANY speech
    this.initialListenTimeout = setTimeout(() => {
      if (this.shouldBeListening && !this.speechDetected && !this.latestCombinedTranscript.trim()) {
        console.log('[Speech] INITIAL LISTENING TIMEOUT EXPIRED (No speech heard in 10s)');
        this.lastErrorCode = 'no-speech';
        this.setState('ERROR');
        this.onErrorCallback?.('no-speech');
        this.stop();
      }
    }, this.initialListenDurationMs);

    if (!this.recognition) {
      this.initRecognition();
    }

    if (!this.recognition) {
      this.onErrorCallback?.('Speech recognition is not supported on this browser.');
      return;
    }

    try {
      this.recognition.continuous = isContinuous;
      this.recognition.interimResults = isContinuous;
      this.recognition.lang = this.currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';
      this.recognition.start();
    } catch {
      // If already started or in transition, restart cleanly
      try {
        this.recognition.stop();
        setTimeout(() => {
          if (this.shouldBeListening) {
            try {
              if (this.recognition) {
                this.recognition.continuous = isContinuous;
                this.recognition.interimResults = isContinuous;
                this.recognition.lang = this.currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';
                this.recognition.start();
              }
            } catch {}
          }
        }, 100);
      } catch (e) {
        console.warn('Recognition start exception:', e);
      }
    }
  }

  public stop() {
    this.shouldBeListening = false;
    this.clearTimers();
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (err) {
        console.warn('Recognition stop error:', err);
      }
    }
    this.isListening = false;
    this.interimTranscript = '';
    this.latestCombinedTranscript = this.finalTranscript;
    this.setState('IDLE');
  }

  /**
   * Stop recognition and wait for the browser engine to flush final results
   * and trigger onend (or timeout after maxWaitMs), returning the latest transcript.
   */
  public async stopAndWait(maxWaitMs = 1500): Promise<string> {
    this.shouldBeListening = false;
    this.clearTimers();

    if (!this.recognition || !this.isListening) {
      this.isListening = false;
      this.interimTranscript = '';
      this.latestCombinedTranscript = this.finalTranscript;
      this.setState('IDLE');
      return this.latestCombinedTranscript;
    }

    return new Promise<string>((resolve) => {
      let isDone = false;
      const done = () => {
        if (!isDone) {
          isDone = true;
          this.isListening = false;
          this.interimTranscript = '';
          this.latestCombinedTranscript = this.finalTranscript;
          this.setState('IDLE');
          resolve(this.latestCombinedTranscript);
        }
      };

      const timer = setTimeout(done, maxWaitMs);

      // Listen for the pending onend
      const originalOnEnd = this.recognition?.onend;
      if (this.recognition) {
        this.recognition.onend = () => {
          clearTimeout(timer);
          try {
            originalOnEnd?.();
          } catch {}
          done();
        };

        try {
          this.recognition.stop();
        } catch (err) {
          console.warn('[Speech] Error in stopAndWait:', err);
          clearTimeout(timer);
          done();
        }
      } else {
        clearTimeout(timer);
        done();
      }
    });
  }

  public abort() {
    this.shouldBeListening = false;
    this.clearTimers();
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch (err) {
        console.warn('Recognition abort error:', err);
      }
      this.recognition = null;
    }
    this.isListening = false;
    this.interimTranscript = '';
    this.latestCombinedTranscript = this.finalTranscript;
    this.setState('IDLE');
  }

  public get listening(): boolean {
    return this.isListening || this.shouldBeListening;
  }
}

/**
 * Indian English Voice Selection & Cache
 * Listens for voiceschanged event and prioritizes Indian English voices:
 * Google English India, Neerja, Heera, Ravi, India, etc.
 * Gracefully falls back to default browser voice if none available.
 */
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesLoaded = false;

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices && voices.length > 0) {
    cachedVoices = voices;
    voicesLoaded = true;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    loadVoices();
  };
}

/**
 * Returns an Indian voice (en-IN or hi-IN), prioritizing friendly Indian school teacher voices.
 * If no en-IN voice exists, returns null so the system falls back to the default voice safely.
 */
export function getIndianVoice(lang: AppLanguage = 'en'): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  if (!voices || voices.length === 0) return null;

  if (lang === 'hi') {
    const hiVoice = voices.find((v) => {
      const code = (v.lang || '').toLowerCase().replace(/_/g, '-');
      return code === 'hi-in' || code.startsWith('hi');
    });
    return hiVoice || null;
  }

  // English (India)
  const enInVoices = voices.filter((v) => {
    const code = (v.lang || '').toLowerCase().replace(/_/g, '-');
    return code === 'en-in';
  });

  const preferredNames = [
    'google english india',
    'neerja',
    'heera',
    'ravi',
    'india',
    'kiran',
    'prabhat',
    'veena',
    'kalpana',
  ];

  // 1. Check preferred Indian voice names among en-IN voices
  for (const name of preferredNames) {
    const found = enInVoices.find((v) => (v.name || '').toLowerCase().includes(name));
    if (found) return found;
  }

  // 2. Any en-IN voice
  if (enInVoices.length > 0) {
    return enInVoices[0];
  }

  // 3. Any voice mentioning 'India' in its name
  const anyIndiaVoice = voices.find((v) => (v.name || '').toLowerCase().includes('india'));
  if (anyIndiaVoice) return anyIndiaVoice;

  // Gracefully fallback to default voice (null) without errors
  return null;
}

/**
 * Text-to-Speech Synthesizer
 * Uses Indian English ('en-IN') or Hindi ('hi-IN') with calibrated speeds:
 * Normal (0.9) and Slow (0.65)
 */
export function speakWord(
  text: string,
  lang: AppLanguage = 'en',
  speed: 'normal' | 'slow' = 'normal',
  onEnd?: () => void
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel(); // Stop any pending speech
  } catch {}

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  utterance.rate = speed === 'slow' ? 0.65 : 0.9;
  utterance.pitch = 1.0;

  // Pick suitable Indian voice if available, otherwise browser uses default voice without error
  const indianVoice = getIndianVoice(lang);
  if (indianVoice) {
    utterance.voice = indianVoice;
  }

  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }

  window.speechSynthesis.speak(utterance);
}

/**
 * Speak syllables with rhythmic micro-pauses
 */
export function speakSyllables(
  syllablesFormatted: string,
  lang: AppLanguage = 'en',
  onEnd?: () => void
) {
  const parts = syllablesFormatted.split('-').map(s => s.trim()).filter(Boolean);
  if (parts.length <= 1) {
    speakWord(syllablesFormatted, lang, 'slow', onEnd);
    return;
  }

  let index = 0;

  function speakNext() {
    if (index >= parts.length) {
      onEnd?.();
      return;
    }
    const part = parts[index];
    index++;
    speakWord(part, lang, 'slow', () => {
      setTimeout(speakNext, 180);
    });
  }

  speakNext();
}
