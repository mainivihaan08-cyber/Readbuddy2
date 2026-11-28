import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2,
  Mic,
  Square,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Activity,
  Sparkles,
  HelpCircle,
  X,
  VolumeX,
  RefreshCw,
  Award,
  AlertCircle,
  Radio,
  Clock,
  AudioWaveform as Waveform
} from 'lucide-react';
import { AppLanguage } from '../types';
import {
  ReadWordItem,
  ReadCombinationItem,
  ReadSentenceItem,
  ReadStoryItem,
} from '../data/readModuleData';
import { speakWord } from '../services/speech';
import {
  wordSimilarity,
  normalizeForCompare,
  arePhoneticallyEquivalent,
  isSingleVowelDifferenceOnly,
} from '../services/soundAnalysis';
import {
  analyzeReadingAttempt,
  recordItemResult,
  recordReadSessionHistory,
  ReadAttemptResult
} from '../services/readProgressEngine';
import { recordAdaptiveAttemptResult } from '../services/aiAdaptiveReadingEngine';
import {
  evaluateChildReadingAttemptWithAudioIsolation,
  VoiceIsolationAttemptResult
} from '../services/smartVoiceIsolationEngine';
import {
  stopMicrophoneStream,
  unlockAudioContext,
} from '../services/audioStreamManager';
import { AudioMeter } from './AudioMeter';
import { triggerSuccessConfetti } from '../utils/confetti';
import { MouthGuideView } from './MouthGuideView';
import { detectFirstDifficultSound } from '../data/mouthGuideData';
import { getActiveChildId, isLenientBeginnerMode } from '../services/storage';
import { isHomophoneOrAliasMatch } from '../data/homophones';
import { matchesIndianAccent } from '../data/indianAccentRules';
import { recordWordMismatch } from '../services/wordMismatchLog';
import {
  buildSmartSessionQueue,
  resolveSessionItemsByIds,
  recordWordRotationOutcome,
  checkAndRefillWordBank,
  getDefaultSessionSize,
  getItemDisplayText,
  normalizeItemText,
  ReadLevelItem,
} from '../services/wordRotationEngine';

interface ReadSessionViewProps {
  language: AppLanguage;
  levelNumber: 1 | 2 | 3 | 4;
  customWordList?: ReadWordItem[]; // For adaptive practice mode
  onClose: () => void;
  onSessionComplete: () => void;
}

function buildDeduplicatedCustomList(list: ReadWordItem[]): ReadLevelItem[] {
  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  const out: ReadLevelItem[] = [];
  for (const item of list) {
    const norm = normalizeItemText(getItemDisplayText(item));
    if (!item?.id || !norm) continue;
    if (seenIds.has(item.id) || seenTexts.has(norm)) continue;
    seenIds.add(item.id);
    seenTexts.add(norm);
    out.push(item);
  }
  return out;
}

export const ReadSessionView: React.FC<ReadSessionViewProps> = ({
  language,
  levelNumber,
  customWordList,
  onClose,
  onSessionComplete,
}) => {
  const activeChildId = getActiveChildId();
  const isCustomMode = Boolean(customWordList && customWordList.length > 0);
  const storageIndexKey = isCustomMode
    ? 'readbuddy_adaptive_practice_index'
    : `readbuddy_level_${levelNumber}_current_index`;
  const sessionIdsKey = isCustomMode
    ? null
    : `readbuddy_level_${levelNumber}_session_ids_${activeChildId}`;

  // Restore exact active batch on mid-session refresh, or generate a fresh smart-rotated queue
  const [items, setItems] = useState<ReadLevelItem[]>(() => {
    if (isCustomMode && customWordList) {
      return buildDeduplicatedCustomList(customWordList);
    }

    try {
      const savedIdxRaw = localStorage.getItem(storageIndexKey);
      const savedIdsRaw = sessionIdsKey ? localStorage.getItem(sessionIdsKey) : null;
      if (savedIdxRaw !== null && savedIdsRaw) {
        const parsedIdx = parseInt(savedIdxRaw, 10);
        const parsedIds = JSON.parse(savedIdsRaw);
        if (Array.isArray(parsedIds) && parsedIds.length > 0) {
          const restored = resolveSessionItemsByIds(levelNumber, parsedIds);
          if (restored.length > 0 && !isNaN(parsedIdx) && parsedIdx >= 0 && parsedIdx < restored.length) {
            return restored;
          }
        }
      }
    } catch {
      // Fall back to fresh smart queue
    }

    const freshBatch = buildSmartSessionQueue(
      levelNumber,
      getDefaultSessionSize(levelNumber),
      activeChildId
    );
    if (sessionIdsKey) {
      try {
        localStorage.setItem(sessionIdsKey, JSON.stringify(freshBatch.map((i) => i.id)));
      } catch {}
    }
    return freshBatch;
  });

  // Restore current practice position from localStorage so refreshing doesn't lose progress
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(storageIndexKey);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < items.length) {
          return parsed;
        }
      }
    } catch {}
    return 0;
  });
  const [attemptCount, setAttemptCount] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSecondsRemaining, setRecordingSecondsRemaining] = useState(5);
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [lastResult, setLastResult] = useState<ReadAttemptResult | null>(null);
  const [lastIsolationResult, setLastIsolationResult] = useState<VoiceIsolationAttemptResult | null>(null);
  const [micPermissionError, setMicPermissionError] = useState(false);
  const [audioRetryPrompt, setAudioRetryPrompt] = useState<{ messageEn: string; messageHi: string } | null>(null);
  const [audioRetryCount, setAudioRetryCount] = useState(0);
  const [mouthGuideSoundId, setMouthGuideSoundId] = useState<string | null>(null);
  const [speechSpeed, setSpeechSpeed] = useState<'normal' | 'slow'>('normal');

  // Live microphone audio signal visualizer state
  const [activeAudioStream, setActiveAudioStream] = useState<MediaStream | null>(null);
  const [audioSignalLevel, setAudioSignalLevel] = useState<number>(0);
  const [visualizerBars, setVisualizerBars] = useState<number[]>([15, 25, 35, 25, 15]);

  // Session stats tracking
  const [sessionAttempted, setSessionAttempted] = useState(0);
  const [sessionMastered, setSessionMastered] = useState(0);

  const recognitionRef = useRef<any>(null);
  const autoAdvanceTimerRef = useRef<any>(null);
  const countdownTimerRef = useRef<any>(null);
  const shortWordSilenceTimerRef = useRef<any>(null);
  const isRecordingRef = useRef<boolean>(false);
  const currentAttemptCountRef = useRef<number>(0);
  const speechCapturedRef = useRef<boolean>(false);
  const latestTranscriptRef = useRef<string>('');
  const latestAlternativesRef = useRef<string[]>([]);
  const voiceDetectedDuringSessionRef = useRef<boolean>(false);
  const voiceFramesCountRef = useRef<number>(0);
  const peakVoiceLevelRef = useRef<number>(0);
  const lastVoiceActiveTimeRef = useRef<number>(0);
  const recordingStartedAtRef = useRef<number>(0);
  const shortWordRetriedEndRef = useRef<boolean>(false);

  // Web Audio API refs for real-time mic signal visualizer
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<any>(null);

  const currentItem: any = items[currentIndex] || items[0];

  const currentText = (
    levelNumber === 1 ? currentItem.word :
    levelNumber === 2 ? currentItem.phrase :
    levelNumber === 3 ? currentItem.sentence :
    currentItem.text
  );

  // Keep attemptCount ref in sync
  useEffect(() => {
    currentAttemptCountRef.current = attemptCount;
  }, [attemptCount]);

  // Silent background check for Gemini word bank refill when < 20 unseen remain
  useEffect(() => {
    checkAndRefillWordBank(levelNumber, activeChildId).catch(() => {});
  }, [levelNumber, activeChildId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAudioVisualizer();
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
      }
      if (shortWordSilenceTimerRef.current) {
        clearTimeout(shortWordSilenceTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {
          // ignore
        }
      }
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
      }
    };
  }, []);

  // Stop real-time audio visualizer
  const stopAudioVisualizer = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioStreamRef.current) {
      stopMicrophoneStream(audioStreamRef.current);
      audioStreamRef.current = null;
    }
    setActiveAudioStream(null);
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioSignalLevel(0);
    setVisualizerBars([15, 25, 35, 25, 15]);
  };

  // Start real-time audio visualizer analyzing microphone signals
  const startAudioVisualizer = async () => {
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass || !navigator.mediaDevices?.getUserMedia) return;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      audioStreamRef.current = stream;

      const audioCtx = new AudioCtxClass();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const renderSignal = () => {
        if (!isRecordingRef.current) return;
        analyser.getByteFrequencyData(dataArray);

        let total = 0;
        for (let i = 0; i < bufferLength; i++) {
          total += dataArray[i];
        }
        const avg = total / bufferLength;
        const normalized = Math.min(100, Math.round((avg / 120) * 100));
        setAudioSignalLevel(normalized);

        // Generate 5 dynamic equalizer bar heights based on frequency spectrum
        const b1 = Math.min(100, Math.max(12, Math.round((dataArray[1] || 0) / 2.2)));
        const b2 = Math.min(100, Math.max(18, Math.round((dataArray[3] || 0) / 1.8)));
        const b3 = Math.min(100, Math.max(25, Math.round((dataArray[5] || 0) / 1.5)));
        const b4 = Math.min(100, Math.max(18, Math.round((dataArray[7] || 0) / 1.8)));
        const b5 = Math.min(100, Math.max(12, Math.round((dataArray[9] || 0) / 2.2)));

        setVisualizerBars([b1, b2, b3, b4, b5]);

        animationFrameRef.current = requestAnimationFrame(renderSignal);
      };

      animationFrameRef.current = requestAnimationFrame(renderSignal);
    } catch (err) {
      console.warn('[ReadSessionView] Live visualizer fallback:', err);
    }
  };

  // Reset state when changing word
  const loadNextItem = (nextIdx: number) => {
    stopAudioVisualizer();
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
    }
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    if (shortWordSilenceTimerRef.current) {
      clearTimeout(shortWordSilenceTimerRef.current);
      shortWordSilenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }
    setIsRecording(false);
    isRecordingRef.current = false;
    speechCapturedRef.current = false;

    if (nextIdx >= items.length) {
      // Session finished: Clear saved level position & active batch so next run rotates fresh words
      try {
        localStorage.removeItem(storageIndexKey);
        if (sessionIdsKey) {
          localStorage.removeItem(sessionIdsKey);
        }
      } catch {}
      recordReadSessionHistory({
        levelNumber,
        levelName: `Level ${levelNumber}`,
        itemsAttempted: Math.max(1, sessionAttempted),
        itemsMastered: sessionMastered,
        accuracyPercent: sessionAttempted > 0 ? Math.round((sessionMastered / sessionAttempted) * 100) : 100,
        wordsToPracticeAgain: [],
        audioRetryCount,
      });
      onSessionComplete();
      return;
    }

    // Persist current level progress index so page refresh resumes right here
    try {
      localStorage.setItem(storageIndexKey, nextIdx.toString());
    } catch {}

    setCurrentIndex(nextIdx);
    setAttemptCount(0);
    setRecordingSecondsRemaining(5);
    setSpeechTranscript('');
    setLastResult(null);
    setLastIsolationResult(null);
    setAudioRetryPrompt(null);
    latestTranscriptRef.current = '';
    latestAlternativesRef.current = [];
    voiceDetectedDuringSessionRef.current = false;
    voiceFramesCountRef.current = 0;
    peakVoiceLevelRef.current = 0;
    lastVoiceActiveTimeRef.current = 0;
  };

  // Restart Level with a Fresh Rotated Batch
  const handleRestartLevel = () => {
    try {
      localStorage.removeItem(storageIndexKey);
      if (sessionIdsKey) {
        localStorage.removeItem(sessionIdsKey);
      }
    } catch {}
    if (!isCustomMode) {
      const freshBatch = buildSmartSessionQueue(
        levelNumber,
        getDefaultSessionSize(levelNumber),
        activeChildId
      );
      setItems(freshBatch);
      if (sessionIdsKey) {
        try {
          localStorage.setItem(sessionIdsKey, JSON.stringify(freshBatch.map((i) => i.id)));
        } catch {}
      }
    }
    loadNextItem(0);
  };

  // Real-time voice energy tracker from AudioMeter
  const handleVoiceActivity = (metrics: {
    levelPercent: number;
    isVoiceActive: boolean;
    barHeights: number[];
  }) => {
    if (!isRecordingRef.current || speechCapturedRef.current) return;
    if (metrics.isVoiceActive || metrics.levelPercent > 8) {
      voiceDetectedDuringSessionRef.current = true;
      voiceFramesCountRef.current += 1;
      peakVoiceLevelRef.current = Math.max(peakVoiceLevelRef.current, metrics.levelPercent);
      lastVoiceActiveTimeRef.current = Date.now();
    }
  };

  // Play audio pronunciation with Indian English voice and requested speed
  const handlePlayAudio = (rate: 'normal' | 'slow' = speechSpeed) => {
    speakWord(currentText, 'en', rate);
  };

  // 5-Second Rule: Handle Timeout when 5 seconds elapse
  const handleRecordingTimeout = () => {
    stopAudioVisualizer();
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    if (shortWordSilenceTimerRef.current) {
      clearTimeout(shortWordSilenceTimerRef.current);
      shortWordSilenceTimerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsRecording(false);
    isRecordingRef.current = false;

    // If speech was already captured and processed, return
    if (speechCapturedRef.current) {
      return;
    }

    // 1. If any transcript was captured during the 5s window, process it with all alternatives!
    const capturedText = latestTranscriptRef.current || speechTranscript;
    if (capturedText && capturedText.trim().length > 0) {
      speechCapturedRef.current = true;
      processSpokenAudio(capturedText.trim(), latestAlternativesRef.current);
      return;
    }

    // 2. If voice activity / speech sound was detected on the microphone, but speech recognition returned no text:
    const wasVoiceActive =
      voiceDetectedDuringSessionRef.current ||
      voiceFramesCountRef.current >= 2 ||
      peakVoiceLevelRef.current >= 8;

    speechCapturedRef.current = true;
    const newAttemptCount = currentAttemptCountRef.current + 1;
    setAttemptCount(newAttemptCount);
    setSessionAttempted((prev) => prev + 1);

    const isShortWord = currentText.trim().length <= 3;
    const isLenient = isLenientBeginnerMode();
    const isFirstShortWordMiss = isLenient && isShortWord && newAttemptCount === 1;

    if (!isFirstShortWordMiss) {
      recordWordRotationOutcome(levelNumber, currentItem, false, activeChildId);
      recordItemResult(levelNumber, currentItem.id, false);
    }

    if (isFirstShortWordMiss) {
      // Gentle retry prompt for short words on 1st attempt before marking wrong
      setLastResult({
        isRecognized: false,
        clarityScore: wasVoiceActive ? 40 : 0,
        isSuccess: false,
        attemptNumber: newAttemptCount,
        expectedText: currentText,
        spokenText: wasVoiceActive
          ? (language === 'en' ? '(Voice detected · Short word)' : '(आवाज़ दर्ज हुई)')
          : (language === 'en' ? '(Mic missed short sound)' : '(माइक ने छोटी आवाज़ नहीं पकड़ी)'),
        feedbackTextEn: 'Ek baar aur try karo! 😊',
        feedbackTextHi: 'एक बार और ट्राई करो! 😊',
        educationalTipEn: 'Tap Read Aloud and say this short word clearly.',
        educationalTipHi: 'बटन दबाकर इस छोटे शब्द को एक बार फिर साफ बोलें।',
        needsMorePractice: false,
        isFirstShortWordMiss: true,
      });
    } else if (wasVoiceActive) {
      // Voice was heard but words were indistinct / unclear (strict: NO fake green tick!)
      const voiceHeardResult: ReadAttemptResult = {
        isRecognized: false,
        clarityScore: 30, // Honest clarity score for muffled/unclear voice
        isSuccess: false, // Strict: Wrong/unclear speech NEVER gets green tick
        attemptNumber: newAttemptCount,
        expectedText: currentText,
        spokenText: language === 'en' ? '(Voice detected · Unclear pronunciation)' : '(आवाज़ दर्ज हुई · अस्पष्ट उच्चारण)',
        feedbackTextEn: newAttemptCount >= 3
          ? '3 attempts completed! Great effort! You can now proceed to Next.'
          : 'Voice heard! Try speaking more clearly into the mic. Listen and repeat!',
        feedbackTextHi: newAttemptCount >= 3
          ? '३ प्रयास पूरे हुए! बहुत अच्छा प्रयास! अब आप Next दबा सकते हैं।'
          : 'आवाज़ सुनाई दी! कृपया माइक में और स्पष्ट रूप से बोलें। सुनकर दोहराएं!',
        educationalTipEn: newAttemptCount >= 3
          ? 'Tap Next to continue reading practice.'
          : 'Tap Listen first, then speak the exact word while the microphone wave is moving.',
        educationalTipHi: newAttemptCount >= 3
          ? 'आगे बढ़ने के लिए Next दबाएं।'
          : "पहले 'उच्चारण सुनें' दबाएं, फिर माइक वेव के चलते समय सही शब्द बोलें।",
        needsMorePractice: true,
      };

      setLastResult(voiceHeardResult);
    } else {
      // 3. 0% Clarity Rule: Absolute silence / no voice captured
      const timedOutResult: ReadAttemptResult = {
        isRecognized: false,
        clarityScore: 0, // Explicitly 0% clarity
        isSuccess: false,
        attemptNumber: newAttemptCount,
        expectedText: currentText,
        spokenText: language === 'en' ? '(No voice detected - 0% clarity)' : '(कोई ध्वनि नहीं - ०% स्पष्टता)',
        feedbackTextEn: newAttemptCount >= 3
          ? '3 attempts completed! Great effort! You can now proceed to Next.'
          : '0% Clarity · 5s timer elapsed. Listen and try again!',
        feedbackTextHi: newAttemptCount >= 3
          ? '३ प्रयास पूरे हुए! बहुत अच्छा प्रयास! अब आप Next दबा सकते हैं।'
          : '०% स्पष्टता · ५ सेकंड पूरे हुए। उच्चारण सुनकर पुनः बोलें!',
        educationalTipEn: newAttemptCount >= 3
          ? 'Tap Next to continue reading practice.'
          : 'Tap Listen first, then tap Read Aloud and speak while the microphone wave is moving.',
        educationalTipHi: newAttemptCount >= 3
          ? 'आगे बढ़ने के लिए Next दबाएं।'
          : "पहले 'उच्चारण सुनें' दबाएं, फिर माइक वेव के चलते समय ५ सेकंड के अंदर बोलें।",
        needsMorePractice: true,
      };

      setLastResult(timedOutResult);
    }

    // Rule: Auto-advance after 3 attempts or allow tapping Next
    if (newAttemptCount >= 3) {
      autoAdvanceTimerRef.current = setTimeout(() => {
        loadNextItem(currentIndex + 1);
      }, 2800);
    }
  };

  // Start speech recognition with early start + ~1s silence grace for short words
  const handleStartRecording = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    const isShortWord = currentText.trim().length <= 3;

    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
    }
    if (shortWordSilenceTimerRef.current) {
      clearTimeout(shortWordSilenceTimerRef.current);
      shortWordSilenceTimerRef.current = null;
    }

    speechCapturedRef.current = false;
    latestTranscriptRef.current = '';
    latestAlternativesRef.current = [];
    voiceDetectedDuringSessionRef.current = false;
    voiceFramesCountRef.current = 0;
    peakVoiceLevelRef.current = 0;
    lastVoiceActiveTimeRef.current = 0;
    recordingStartedAtRef.current = Date.now();
    shortWordRetriedEndRef.current = false;

    // Unlock AudioContext immediately on user gesture
    unlockAudioContext();

    // Helper to create & start Web Speech recognition synchronously
    const launchRecognition = () => {
      if (!SpeechRecognition) return;
      try {
        if (recognitionRef.current) {
          try {
            recognitionRef.current.abort();
          } catch {}
        }

        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
        // For sentences/stories keep continuous=true; for short words keep single-utterance but guard early silence
        recognition.continuous = levelNumber >= 3;
        recognition.interimResults = true;
        recognition.maxAlternatives = 5;

        recognition.onstart = () => {
          console.log('[ReadSessionView] SpeechRecognition active');
        };

        recognition.onspeechstart = () => {
          voiceDetectedDuringSessionRef.current = true;
          lastVoiceActiveTimeRef.current = Date.now();
        };

        recognition.onresult = (event: any) => {
          voiceDetectedDuringSessionRef.current = true;
          lastVoiceActiveTimeRef.current = Date.now();

          if (shortWordSilenceTimerRef.current) {
            clearTimeout(shortWordSilenceTimerRef.current);
            shortWordSilenceTimerRef.current = null;
          }

          let bestTranscript = '';
          let highestSimilarity = 0;
          const alternativesList: string[] = [];

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const res = event.results[i];
            if (!res) continue;
            for (let a = 0; a < res.length; a++) {
              const altText = res[a]?.transcript?.trim();
              if (altText && !alternativesList.includes(altText)) {
                alternativesList.push(altText);
              }
            }
            if (res[0]?.transcript) {
              bestTranscript = res[0].transcript.trim();
            }
          }

          const cleanTarget = normalizeForCompare(currentText, language).toLowerCase();
          const lenientOn = isLenientBeginnerMode();
          let matchedWinningAlt: string | null = null;

          // Evaluate ALL up to 5 alternatives to find exact/alias/Indian accent/phonetic/closest match
          for (const alt of alternativesList) {
            const cleanAlt = normalizeForCompare(alt, language).toLowerCase();
            const sim = wordSimilarity(cleanTarget, cleanAlt);

            if (cleanAlt === cleanTarget) {
              bestTranscript = alt;
              highestSimilarity = 1.0;
              matchedWinningAlt = alt;
              break;
            }

            // Indian accent tolerance match
            if (matchesIndianAccent(cleanTarget, cleanAlt)) {
              bestTranscript = alt;
              highestSimilarity = 1.0;
              matchedWinningAlt = alt;
              break;
            }

            if (lenientOn) {
              const isAlias =
                isHomophoneOrAliasMatch(currentText, alt) ||
                isHomophoneOrAliasMatch(cleanTarget, cleanAlt);
              const isShortLenientMatch =
                isShortWord &&
                (isAlias ||
                  arePhoneticallyEquivalent(cleanTarget, cleanAlt) ||
                  isSingleVowelDifferenceOnly(cleanTarget, cleanAlt));
              if (isAlias || isShortLenientMatch) {
                bestTranscript = alt;
                highestSimilarity = Math.max(sim, 0.9);
                matchedWinningAlt = alt;
                break;
              }
            }

            if (sim > highestSimilarity) {
              highestSimilarity = sim;
              bestTranscript = alt;
            }
          }

          if (alternativesList.length > 0) {
            latestAlternativesRef.current = alternativesList;
          }

          if (bestTranscript) {
            latestTranscriptRef.current = bestTranscript;
            setSpeechTranscript(bestTranscript);

            // If exact, Indian accent match, lenient match, or high accuracy match, process immediately!
            const cleanBest = normalizeForCompare(bestTranscript, language).toLowerCase();
            const isExact = cleanBest === cleanTarget || matchesIndianAccent(cleanTarget, cleanBest);
            const isHighAccuracy =
              (cleanTarget.length >= 4 && highestSimilarity >= 0.85) ||
              (levelNumber === 1 && cleanTarget.length >= 4 && highestSimilarity >= 0.80);

            if ((matchedWinningAlt || isExact || isHighAccuracy) && !speechCapturedRef.current) {
              speechCapturedRef.current = true;
              if (countdownTimerRef.current) {
                clearInterval(countdownTimerRef.current);
              }
              processSpokenAudio(matchedWinningAlt || bestTranscript, alternativesList);
            } else if (isShortWord && !speechCapturedRef.current) {
              // For short words, allow ~1 second (1050ms) of silence before ending if child pauses briefly
              shortWordSilenceTimerRef.current = setTimeout(() => {
                if (!speechCapturedRef.current && latestTranscriptRef.current && isRecordingRef.current) {
                  speechCapturedRef.current = true;
                  if (countdownTimerRef.current) {
                    clearInterval(countdownTimerRef.current);
                  }
                  processSpokenAudio(latestTranscriptRef.current, latestAlternativesRef.current);
                }
              }, 1050);
            }
          }
        };

        recognition.onerror = (err: any) => {
          console.warn('[ReadSessionView] Speech recognition error event:', err.error);
          if (err.error === 'not-allowed') {
            setMicPermissionError(true);
          }
        };

        recognition.onend = () => {
          console.log('[ReadSessionView] SpeechRecognition onend');
          if (speechCapturedRef.current || !isRecordingRef.current) return;

          const elapsedSinceStart = Date.now() - recordingStartedAtRef.current;
          const silenceSinceLastVoice =
            lastVoiceActiveTimeRef.current > 0
              ? Date.now() - lastVoiceActiveTimeRef.current
              : 1050;

          if (isShortWord) {
            // Do NOT stop on first short silence for short words: wait ~1s of silence or re-arm once if empty & early
            if (latestTranscriptRef.current) {
              const remainingSilenceMs = Math.max(0, 1000 - silenceSinceLastVoice);
              if (remainingSilenceMs <= 50) {
                speechCapturedRef.current = true;
                processSpokenAudio(latestTranscriptRef.current, latestAlternativesRef.current);
              } else {
                if (shortWordSilenceTimerRef.current) {
                  clearTimeout(shortWordSilenceTimerRef.current);
                }
                shortWordSilenceTimerRef.current = setTimeout(() => {
                  if (!speechCapturedRef.current && latestTranscriptRef.current && isRecordingRef.current) {
                    speechCapturedRef.current = true;
                    if (countdownTimerRef.current) {
                      clearInterval(countdownTimerRef.current);
                    }
                    processSpokenAudio(latestTranscriptRef.current, latestAlternativesRef.current);
                  }
                }, remainingSilenceMs);
              }
            } else if (!shortWordRetriedEndRef.current && elapsedSinceStart < 3200) {
              // No transcript yet and ended early on initial brief silence — re-arm once cleanly
              shortWordRetriedEndRef.current = true;
              setTimeout(() => {
                if (isRecordingRef.current && !speechCapturedRef.current) {
                  launchRecognition();
                }
              }, 60);
            }
          } else if (latestTranscriptRef.current) {
            speechCapturedRef.current = true;
            processSpokenAudio(latestTranscriptRef.current, latestAlternativesRef.current);
          }
        };

        recognition.start();
      } catch (e) {
        console.warn('[ReadSessionView] SpeechRecognition.start threw:', e);
      }
    };

    // 1. SYNCHRONOUSLY start SpeechRecognition FIRST on user tap (starts slightly earlier for short words)
    launchRecognition();

    setMicPermissionError(false);
    setAudioRetryPrompt(null);
    setIsRecording(true);
    isRecordingRef.current = true;
    setSpeechTranscript('');
    setRecordingSecondsRemaining(5);

    // 2. Start 5-second Countdown Interval
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    const startTime = Date.now();
    countdownTimerRef.current = setInterval(() => {
      const elapsedMs = Date.now() - startTime;
      const elapsed = Math.floor(elapsedMs / 1000);
      const remaining = Math.max(0, 5 - elapsed);
      setRecordingSecondsRemaining(remaining);

      // Silence threshold: wait at least ~1.1s of silence (and >= 1.5s elapsed for short words) before ending
      const minElapsedBeforeAutoEnd = isShortWord ? 1500 : 1200;
      const silenceWaitMs = isShortWord ? 1050 : 1200;

      if (
        elapsedMs >= minElapsedBeforeAutoEnd &&
        voiceFramesCountRef.current >= 3 &&
        lastVoiceActiveTimeRef.current > 0 &&
        Date.now() - lastVoiceActiveTimeRef.current >= silenceWaitMs &&
        latestTranscriptRef.current &&
        !speechCapturedRef.current
      ) {
        clearInterval(countdownTimerRef.current);
        handleRecordingTimeout();
        return;
      }

      if (remaining <= 0) {
        clearInterval(countdownTimerRef.current);
        handleRecordingTimeout();
      }
    }, 250);
  };

  // Stop recording manually
  const handleStopRecording = () => {
    stopAudioVisualizer();
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    if (shortWordSilenceTimerRef.current) {
      clearTimeout(shortWordSilenceTimerRef.current);
      shortWordSilenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
    }
    setIsRecording(false);
    isRecordingRef.current = false;
    handleRecordingTimeout();
  };

  // Fallback simulator for browsers without Web Speech API
  const simulateRecording = () => {
    setIsRecording(true);
    isRecordingRef.current = true;
    setRecordingSecondsRemaining(5);

    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    const startTime = Date.now();
    countdownTimerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = Math.max(0, 5 - elapsed);
      setRecordingSecondsRemaining(remaining);
      if (remaining <= 0) {
        clearInterval(countdownTimerRef.current);
      }
    }, 250);

    setTimeout(() => {
      stopAudioVisualizer();
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
      }
      setIsRecording(false);
      isRecordingRef.current = false;
      const spoken = currentText;
      setSpeechTranscript(spoken);
      processSpokenAudio(spoken, [spoken]);
    }, 1500);
  };

  // Process and analyze child reading (with 5 alternatives + 2-attempt grace for short words + mismatch log)
  const processSpokenAudio = async (spoken: string, alternatives: string[] = []) => {
    stopAudioVisualizer();
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    if (shortWordSilenceTimerRef.current) {
      clearTimeout(shortWordSilenceTimerRef.current);
      shortWordSilenceTimerRef.current = null;
    }
    setIsRecording(false);
    isRecordingRef.current = false;

    const allAlternatives =
      alternatives.length > 0 ? alternatives : latestAlternativesRef.current;

    // Increment attempt count on every attempt (even 0% clarity)
    const newAttemptCount = currentAttemptCountRef.current + 1;
    setAttemptCount(newAttemptCount);
    currentAttemptCountRef.current = newAttemptCount;
    setSessionAttempted((prev) => prev + 1);

    // Run Voice Isolation Pipeline
    const isolationResult = await evaluateChildReadingAttemptWithAudioIsolation({
      targetText: currentText,
      spokenTranscript: spoken,
      attemptNumber: newAttemptCount,
      levelNumber,
      hasMicPermission: true,
      language,
    });

    setLastIsolationResult(isolationResult);

    const result = analyzeReadingAttempt(
      currentText,
      isolationResult.deduplicatedTranscript || spoken,
      newAttemptCount,
      language,
      allAlternatives
    );

    // If 3 attempts completed, show clear Next unlock message
    if (!result.isSuccess && newAttemptCount >= 3) {
      result.feedbackTextEn = '3 attempts completed! Great effort! You can proceed to the next word.';
      result.feedbackTextHi = '३ प्रयास पूरे हुए! बहुत अच्छा प्रयास! अब आप अगले शब्द पर जा सकते हैं।';
    }

    setLastResult(result);

    // For short words in lenient mode: give 2 attempts before marking wrong or logging mismatch
    if (!result.isFirstShortWordMiss) {
      // Save outcome in rotation engine (3-in-a-row mastery + spaced repetition + last 30 ring buffer)
      recordWordRotationOutcome(levelNumber, currentItem, result.isSuccess, activeChildId);

      // Save result in progress engine
      recordItemResult(levelNumber, currentItem.id, result.isSuccess);

      // Call AI Adaptive Reading Engine to update child-specific word difficulty
      if (levelNumber === 1 && currentItem.word) {
        recordAdaptiveAttemptResult(currentItem, result.isSuccess, result.spokenText || spoken);
      }

      // Log mismatch whenever a word is marked wrong with heard alternatives
      if (!result.isSuccess) {
        const heardList = allAlternatives.length > 0 ? allAlternatives : [spoken];
        recordWordMismatch(currentText, heardList);
      }
    }

    if (result.isSuccess) {
      // RULE: Green tick -> Mastered, confetti, auto advance
      setSessionMastered((prev) => prev + 1);
      triggerSuccessConfetti();

      autoAdvanceTimerRef.current = setTimeout(() => {
        loadNextItem(currentIndex + 1);
      }, 2000);
    } else {
      // RULE: 3 wrong attempts -> Unlock Next and auto advance after brief delay
      if (newAttemptCount >= 3) {
        autoAdvanceTimerRef.current = setTimeout(() => {
          loadNextItem(currentIndex + 1);
        }, 2800);
      }
    }
  };

  // Next is enabled if: Green tick (isSuccess) OR 3 attempts completed (0% or any clarity)
  const canGoNext = Boolean(lastResult?.isSuccess || attemptCount >= 3);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 select-none animate-in fade-in">
      {/* Top Header Bar */}
      <div className="max-w-md mx-auto w-full flex items-center justify-between text-white shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={onClose}
            className="p-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white transition active:scale-95 cursor-pointer"
            title="Exit Session"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-500/30 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-400/30">
                Level {levelNumber}
              </span>
              {levelNumber === 1 && currentItem.stageName && (
                <span className="text-[10px] font-bold text-slate-300">
                  {language === 'en' ? currentItem.stageName : currentItem.stageNameHi}
                </span>
              )}
            </div>
            <h2 className="text-xs font-bold text-slate-200">
              {language === 'en' ? 'Structured Reading Practice' : 'संरचित वाचन अभ्यास'}
            </h2>
          </div>
        </div>

        {/* Progress Counter & Restart */}
        <div className="flex items-center gap-1.5">
          {currentIndex > 0 && (
            <button
              onClick={handleRestartLevel}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-amber-300 transition cursor-pointer"
              title={language === 'en' ? 'Start Level from Beginning' : 'शुरुआत से पुनः शुरू करें'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="text-xs font-mono font-black text-amber-400 bg-white/10 px-2.5 py-1 rounded-xl">
            {currentIndex + 1} / {items.length}
          </span>
          <button
            onClick={onClose}
            className="p-2 rounded-2xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Reading Card (Distraction-Free & Large Font) */}
      <div className="max-w-md mx-auto w-full flex-1 flex flex-col justify-center my-3">
        <div className="bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-100 flex flex-col items-center justify-center text-center relative overflow-hidden space-y-3.5">
          {/* Level 1: Single Word Display (Huge Typography) */}
          {levelNumber === 1 && (
            <div className="space-y-2.5 my-2">
              {currentItem.visualEmoji && (
                <span className="text-5xl block animate-bounce" role="img" aria-label="word illustration">
                  {currentItem.visualEmoji}
                </span>
              )}
              <h1 className="text-5xl sm:text-6xl font-black text-slate-900 tracking-wide break-words">
                {currentText}
              </h1>

              {currentItem.syllables && currentItem.syllables.length > 1 && (
                <div className="flex items-center justify-center gap-1 text-xs font-mono font-bold text-indigo-600">
                  {currentItem.syllables.map((syl: string, idx: number) => (
                    <span key={idx} className="bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                      {syl}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-xs text-slate-500 font-medium">
                {language === 'en' ? currentItem.meaningEn : currentItem.meaningHi}
              </p>
            </div>
          )}

          {/* Level 2: Word Combination Display */}
          {levelNumber === 2 && (
            <div className="space-y-3 my-3">
              {currentItem.visualEmoji && (
                <span className="text-4xl block" role="img" aria-label="phrase illustration">
                  {currentItem.visualEmoji}
                </span>
              )}
              <h1 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-normal leading-tight">
                {currentText}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {language === 'en' ? currentItem.meaningEn : currentItem.meaningHi}
              </p>
            </div>
          )}

          {/* Level 3: Short Sentence Display */}
          {levelNumber === 3 && (
            <div className="space-y-3 my-2 text-left w-full">
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
                  {currentText}
                </h1>
              </div>
              <p className="text-xs text-slate-500 font-medium text-center">
                {language === 'en' ? currentItem.meaningEn : currentItem.meaningHi}
              </p>
            </div>
          )}

          {/* Level 4: Paragraph & Story Display */}
          {levelNumber === 4 && (
            <div className="space-y-3 my-1 text-left w-full max-h-[42vh] overflow-y-auto pr-1">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <h3 className="text-base font-black text-slate-900">
                  {language === 'en' ? currentItem.title : currentItem.titleHi}
                </h3>
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                  {currentItem.wordCount} words
                </span>
              </div>
              <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-200">
                {currentText}
              </p>
            </div>
          )}

          {/* Audio Listen Buttons & Speed Controls */}
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              onClick={() => handlePlayAudio(speechSpeed)}
              className="px-4 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm shadow-indigo-200"
            >
              <Volume2 className="w-4 h-4 text-white" />
              <span>{language === 'en' ? 'Listen' : 'उच्चारण सुनें'}</span>
            </button>

            <button
              onClick={() => {
                setSpeechSpeed('normal');
                handlePlayAudio('normal');
              }}
              className={`px-3 py-2 rounded-2xl text-xs font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer border ${
                speechSpeed === 'normal'
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-extrabold shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent'
              }`}
              title="Normal speed: 0.9x"
            >
              <span>Normal (0.9)</span>
            </button>

            <button
              onClick={() => {
                setSpeechSpeed('slow');
                handlePlayAudio('slow');
              }}
              className={`px-3 py-2 rounded-2xl text-xs font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer border ${
                speechSpeed === 'slow'
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-extrabold shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent'
              }`}
              title="Slow speed: 0.65x"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Slow (0.65)</span>
            </button>
          </div>

          {/* LIVE MICROPHONE AUDIO SIGNAL VISUALIZER (Real-time Web Audio AnalyserNode AudioMeter) */}
          {isRecording && (
            <div className="w-full space-y-2 animate-in fade-in">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-black text-indigo-700 flex items-center gap-1.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                  </span>
                  <span>{language === 'en' ? 'Recording Voice...' : 'आवाज़ रिकॉर्ड हो रही है...'}</span>
                </span>

                <div className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full text-xs font-mono font-extrabold text-indigo-800">
                  <Clock className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                  <span>{recordingSecondsRemaining}s</span>
                </div>
              </div>

              <AudioMeter
                isRecording={isRecording}
                isVoiceActive={voiceDetectedDuringSessionRef.current}
                language={language}
                barCount={9}
                size="md"
                showLevelText={true}
                showActivityBadge={true}
                onVoiceActivity={handleVoiceActivity}
                onError={(err) => {
                  if (err?.name === 'NotAllowedError') {
                    setMicPermissionError(true);
                  }
                }}
              />

              {speechTranscript && (
                <div className="p-2.5 bg-indigo-50/95 rounded-xl border border-indigo-200 text-xs font-bold text-indigo-900 flex items-center justify-between animate-in fade-in">
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{language === 'en' ? 'Hearing:' : 'पहचाना:'} <strong className="text-slate-900 font-extrabold">"{speechTranscript}"</strong></span>
                  </span>
                  <span className="text-[10px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full font-extrabold shrink-0">
                    {language === 'en' ? 'Live Voice' : 'लाइव आवाज़'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Real-time Supportive Feedback Card (Shows 0% to 100% Clarity) */}
          {lastResult && !isRecording && (
            <div className={`w-full p-4 rounded-2xl border text-left space-y-2 animate-in fade-in ${
              lastResult.isSuccess
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 shadow-xs'
                : lastResult.isFirstShortWordMiss
                ? 'bg-sky-50 border-sky-200 text-sky-950 shadow-xs'
                : attemptCount >= 3
                ? 'bg-indigo-50 border-indigo-300 text-indigo-950 shadow-xs'
                : 'bg-amber-50 border-amber-200 text-amber-950 shadow-xs'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-black text-sm">
                  {lastResult.isSuccess ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : attemptCount >= 3 ? (
                    <Award className="w-5 h-5 text-indigo-600" />
                  ) : (
                    <Activity className={`w-5 h-5 ${lastResult.isFirstShortWordMiss ? 'text-sky-600' : 'text-amber-600'}`} />
                  )}
                  <span>
                    {language === 'en' ? lastResult.feedbackTextEn : lastResult.feedbackTextHi}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className={`text-xs font-mono font-black px-2.5 py-0.5 rounded-full shadow-2xs border ${
                    lastResult.isSuccess
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : lastResult.isFirstShortWordMiss
                      ? 'bg-sky-100 text-sky-800 border-sky-200'
                      : lastResult.clarityScore === 0
                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}>
                    {lastResult.clarityScore}% Clarity
                  </span>
                </div>
              </div>

              {/* Recognition Details & Attempt Confirmation */}
              <div className="text-[11px] text-slate-600 flex items-center justify-between pt-1 border-t border-slate-200/60">
                <span>Heard: <strong className="text-slate-900">{lastResult.spokenText}</strong></span>
                <span className="font-bold">
                  {lastResult.isSuccess
                    ? '✓ Green Tick (Next Available)'
                    : lastResult.isFirstShortWordMiss
                    ? (language === 'en' ? '1 more try before wrong' : 'गलत से पहले १ और मौका')
                    : attemptCount >= 3
                    ? '3 Attempts Done (Next Unlocked)'
                    : `Attempt ${attemptCount} of 3 Registered`}
                </span>
              </div>

              {lastResult.educationalTipEn && (
                <p className="text-[11px] text-slate-700 italic pt-0.5">
                  💡 {language === 'en' ? lastResult.educationalTipEn : lastResult.educationalTipHi}
                </p>
              )}

              {!lastResult.isSuccess && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (autoAdvanceTimerRef.current) {
                        clearTimeout(autoAdvanceTimerRef.current);
                        autoAdvanceTimerRef.current = null;
                      }
                      setMouthGuideSoundId(detectFirstDifficultSound(currentText));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-xs shadow-2xs active:scale-95 transition cursor-pointer"
                  >
                    <span>🤖</span>
                    <span>{language === 'en' ? 'See how to say' : 'कैसे बोलें देखें'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Microphone Permission Warning */}
          {micPermissionError && (
            <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-2.5 animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  {language === 'en'
                    ? 'Microphone access needs permission. Please allow mic in browser settings.'
                    : 'माइक की अनुमति आवश्यक है। कृपया ब्राउज़र में अनुमति दें।'}
                </span>
              </div>
              <button
                onClick={handleStartRecording}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shrink-0 transition active:scale-95 cursor-pointer shadow-xs"
              >
                {language === 'en' ? 'Retry Mic' : 'पुनः प्रयास'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Action Controls */}
      <div className="max-w-md mx-auto w-full space-y-3 shrink-0">
        {/* Attempt Indicators (3 Dots) */}
        <div className="flex items-center justify-between px-2 text-xs text-slate-300">
          <div className="flex items-center gap-1.5 font-bold">
            <span>Attempt: {attemptCount} / 3</span>
            {attemptCount >= 3 && !lastResult?.isSuccess && (
              <span className="text-[10px] text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded font-bold">
                ✓ Rule: Next Unlocked
              </span>
            )}
            {lastResult?.isSuccess && (
              <span className="text-[10px] text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded font-bold">
                ✓ Green Tick
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((dot) => {
              const isAttempted = attemptCount >= dot;
              const isSuccessDot = isAttempted && lastResult?.isSuccess;
              const isGentleDot = isAttempted && dot === 1 && lastResult?.isFirstShortWordMiss;
              return (
                <span
                  key={dot}
                  className={`w-3.5 h-3.5 rounded-full transition-all duration-300 ${
                    isAttempted
                      ? isSuccessDot
                        ? 'bg-emerald-400 ring-2 ring-emerald-300 shadow-md shadow-emerald-400/50 scale-110'
                        : isGentleDot
                        ? 'bg-amber-400 ring-2 ring-amber-300 shadow-md shadow-amber-400/50 scale-110'
                        : 'bg-rose-500 ring-2 ring-rose-400 shadow-md shadow-rose-500/50 scale-110'
                      : 'bg-white/20'
                  }`}
                  title={`Attempt ${dot}`}
                />
              );
            })}
          </div>
        </div>

        {/* Big Mic Button & Next Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={isRecording ? handleStopRecording : handleStartRecording}
            className={`flex-1 py-4 rounded-3xl font-black text-base text-white flex items-center justify-center gap-2 shadow-xl active:scale-95 transition cursor-pointer ${
              isRecording
                ? 'bg-rose-600 animate-pulse ring-4 ring-rose-400/50'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-5 h-5 fill-white" />
                <span className="flex items-center gap-1.5">
                  <span>Stop</span>
                  <span className="bg-white/25 px-2 py-0.5 rounded-full text-xs font-mono font-bold flex items-center gap-1">
                    <Clock className="w-3 h-3 animate-spin" />
                    {recordingSecondsRemaining}s
                  </span>
                </span>
              </>
            ) : (
              <>
                <Mic className="w-5 h-5" />
                <span>
                  {attemptCount === 0 ? 'Read Aloud (5s)' : 'Read Again (5s)'}
                </span>
              </>
            )}
          </button>

          {/* Next Word Button (Unlocks on Green Tick OR 3 Attempts with any clarity) */}
          <button
            onClick={() => loadNextItem(currentIndex + 1)}
            disabled={!canGoNext}
            className={`px-6 py-4 rounded-3xl font-black text-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
              canGoNext
                ? 'bg-gradient-to-r from-emerald-500 via-teal-600 to-emerald-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-xl shadow-emerald-500/30 ring-2 ring-emerald-400 animate-bounce'
                : 'bg-white/10 text-slate-500 cursor-not-allowed border border-white/5'
            }`}
          >
            <span>Next</span>
            {lastResult?.isSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-white" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Additive Mouth Guide Modal */}
      {mouthGuideSoundId && (
        <MouthGuideView
          language={language}
          childId={getActiveChildId()}
          initialSoundId={mouthGuideSoundId}
          onClose={() => setMouthGuideSoundId(null)}
        />
      )}
    </div>
  );
};
