import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowLeft,
  Volume2,
  Play,
  RotateCcw,
  Mic,
  Square,
  CheckCircle2,
  AlertCircle,
  Gauge,
  Sparkles
} from 'lucide-react';
import { AppLanguage } from '../types';
import {
  MOUTH_GUIDE_CATEGORIES,
  MOUTH_GUIDE_SOUNDS,
  MouthGuideSound,
  getMouthGuideSoundById
} from '../data/mouthGuideData';
import { MouthGuideRobot, MouthGuideActiveStep } from './MouthGuideRobot';
import {
  getMouthGuideProgress,
  saveMouthGuideAttempt,
  MouthGuideProgressMap
} from '../services/mouthGuideStorage';
import { speakWord } from '../services/speech';
import { analyzeReadingAttempt } from '../services/readProgressEngine';
import { AudioRecorder } from '../services/audioRecorder';
import { ensureMicrophoneGranted } from '../utils/permissionManager';
import { playSuccessChime, playEncouragingTone } from '../utils/soundEffects';

interface MouthGuideViewProps {
  language: AppLanguage;
  childId?: string;
  initialSoundId?: string | null;
  onClose: () => void;
}

export const MouthGuideView: React.FC<MouthGuideViewProps> = ({
  language,
  childId,
  initialSoundId,
  onClose,
}) => {
  const [selectedSound, setSelectedSound] = useState<MouthGuideSound | null>(() =>
    initialSoundId ? getMouthGuideSoundById(initialSoundId) : null
  );
  const [progressMap, setProgressMap] = useState<MouthGuideProgressMap>(() =>
    getMouthGuideProgress(childId)
  );

  // Robot animation & playback states
  const [activeStep, setActiveStep] = useState<MouthGuideActiveStep>(0);
  const [isPlayingAnim, setIsPlayingAnim] = useState(false);
  const [isSlowAnim, setIsSlowAnim] = useState(false);

  // Try-it-yourself ("Ab tum bolo") states
  const [selectedWordIdx, setSelectedWordIdx] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSecLeft, setRecordingSecLeft] = useState(4);
  const [heardText, setHeardText] = useState('');
  const [attemptResult, setAttemptResult] = useState<'correct' | 'try-again' | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [childAudioUrl, setChildAudioUrl] = useState<string | null>(null);
  const [isPlayingChildAudio, setIsPlayingChildAudio] = useState(false);

  const animTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const recognitionRef = useRef<any>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRecorderRef = useRef<AudioRecorder>(new AudioRecorder());
  const capturedTranscriptRef = useRef<string>('');
  const evaluatedRef = useRef<boolean>(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const clearAllTimers = () => {
    animTimersRef.current.forEach((t) => clearTimeout(t));
    animTimersRef.current = [];
  };

  useEffect(() => {
    setProgressMap(getMouthGuideProgress(childId));
  }, [childId]);

  useEffect(() => {
    if (initialSoundId) {
      setSelectedSound(getMouthGuideSoundById(initialSoundId));
    }
  }, [initialSoundId]);

  // Reset practice state when switching sound
  useEffect(() => {
    clearAllTimers();
    setActiveStep(0);
    setIsPlayingAnim(false);
    setIsSlowAnim(false);
    setSelectedWordIdx(0);
    setAttemptResult(null);
    setHeardText('');
    setMicError(null);
    if (childAudioUrl) {
      URL.revokeObjectURL(childAudioUrl);
      setChildAudioUrl(null);
    }
    return () => {
      clearAllTimers();
    };
  }, [selectedSound?.id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const currentExampleWord =
    selectedSound?.exampleWords[selectedWordIdx] || selectedSound?.exampleWords[0] || '';

  // Run 3-step robot mouth animation + TTS
  const handlePlayGuide = (speed: 'normal' | 'slow') => {
    if (!selectedSound) return;
    clearAllTimers();
    setIsSlowAnim(speed === 'slow');
    setIsPlayingAnim(true);
    setActiveStep(1);

    const stepMs = speed === 'slow' ? 1100 : 650;

    animTimersRef.current.push(
      setTimeout(() => setActiveStep(2), stepMs),
      setTimeout(() => setActiveStep(3), stepMs * 2),
      setTimeout(() => {
        setIsPlayingAnim(false);
        setActiveStep(0);
      }, stepMs * 3 + 700)
    );

    const speechText = `${selectedSound.ttsSoundText}`;
    speakWord(speechText, 'en', speed);
  };

  // Replay individual step (1, 2, or 3)
  const handleReplayStep = (step: 1 | 2 | 3) => {
    if (!selectedSound) return;
    clearAllTimers();
    setIsSlowAnim(false);
    setActiveStep(step);
    setIsPlayingAnim(true);

    animTimersRef.current.push(
      setTimeout(() => {
        setIsPlayingAnim(false);
      }, 1600)
    );

    if (step === 3) {
      speakWord(currentExampleWord, 'en', 'slow');
    }
  };

  // Start "Ab tum bolo" pronunciation recording + check using EXISTING analyzeReadingAttempt
  const handleStartTryYourself = async () => {
    if (!selectedSound) return;

    if (isRecording) {
      await finishTryYourselfRecording();
      return;
    }

    const granted = await ensureMicrophoneGranted(language);
    if (!granted) {
      setMicError(
        language === 'en'
          ? 'Please allow microphone access to try speaking.'
          : 'बोलने का अभ्यास करने के लिए माइक की अनुमति दें।'
      );
      return;
    }

    setMicError(null);
    setAttemptResult(null);
    setHeardText('');
    capturedTranscriptRef.current = '';
    evaluatedRef.current = false;

    if (childAudioUrl) {
      URL.revokeObjectURL(childAudioUrl);
      setChildAudioUrl(null);
    }

    setIsRecording(true);
    setRecordingSecLeft(4);
    setActiveStep(3);
    setIsPlayingAnim(true);

    // Start AudioRecorder so child can play back their own recording
    await audioRecorderRef.current.start();

    // Start Web Speech Recognition to evaluate via existing analyzeReadingAttempt
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        if (recognitionRef.current) {
          try {
            recognitionRef.current.abort();
          } catch {}
        }
        const rec = new SpeechRecognition();
        recognitionRef.current = rec;
        rec.lang = 'en-IN';
        rec.continuous = false;
        rec.interimResults = true;
        rec.maxAlternatives = 3;

        rec.onresult = (event: any) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const txt = event.results[i]?.[0]?.transcript?.trim();
            if (txt) {
              capturedTranscriptRef.current = txt;
              setHeardText(txt);
            }
          }
        };

        rec.onerror = () => {};
        rec.start();
      } catch {
        // Ignore if SpeechRecognition cannot run simultaneously on this device
      }
    }

    if (countdownRef.current) clearInterval(countdownRef.current);
    const startTs = Date.now();
    countdownRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTs) / 1000);
      const rem = Math.max(0, 4 - elapsed);
      setRecordingSecLeft(rem);
      if (rem <= 0) {
        if (countdownRef.current) clearInterval(countdownRef.current);
        finishTryYourselfRecording();
      }
    }, 250);
  };

  const finishTryYourselfRecording = async () => {
    if (evaluatedRef.current || !selectedSound) return;
    evaluatedRef.current = true;

    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }

    const recResult = await audioRecorderRef.current.stop();
    setIsRecording(false);
    setIsPlayingAnim(false);
    setActiveStep(0);

    if (recResult?.blob && recResult.blob.size > 0) {
      const url = URL.createObjectURL(recResult.blob);
      setChildAudioUrl(url);
    }

    const spoken = capturedTranscriptRef.current.trim();
    // Call EXISTING pronunciation-check method without modifying it
    const check = analyzeReadingAttempt(currentExampleWord, spoken, 1, 'en');
    const resultState = check.isSuccess ? 'correct' : 'try-again';

    setAttemptResult(resultState);
    if (resultState === 'correct') {
      playSuccessChime();
    } else {
      playEncouragingTone();
    }

    // Save practice count & last result under "mouthGuide_" key, linked to existing childId (read-only)
    const updatedProgress = saveMouthGuideAttempt(
      selectedSound.id,
      resultState,
      currentExampleWord,
      childId
    );
    setProgressMap(updatedProgress);
  };

  const handlePlayChildRecording = () => {
    if (!childAudioUrl) return;
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    const audio = new Audio(childAudioUrl);
    audioElRef.current = audio;
    setIsPlayingChildAudio(true);
    audio.onended = () => setIsPlayingChildAudio(false);
    audio.onerror = () => setIsPlayingChildAudio(false);
    audio.play().catch(() => setIsPlayingChildAudio(false));
  };

  const handlePlayCorrectExample = () => {
    if (!currentExampleWord) return;
    speakWord(currentExampleWord, 'en', 'normal');
  };

  const soundStats = selectedSound ? progressMap[selectedSound.id] : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden animate-in fade-in duration-200"
      role="dialog"
      aria-label="Mouth Guide"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-3 shrink-0">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedSound ? (
              <button
                type="button"
                onClick={() => setSelectedSound(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Back to all sounds"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : null}

            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-slate-900 truncate">
                {selectedSound
                  ? `Sound ${selectedSound.label} · Mouth Guide`
                  : language === 'en'
                  ? 'Mouth Guide'
                  : 'माउथ गाइड (कैसे बोलें)'}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {selectedSound
                  ? `${selectedSound.categoryLabelEn} · ${selectedSound.ipa}`
                  : language === 'en'
                  ? 'Watch Buddy show lips, tongue, and air for each sound'
                  : 'रोबोट से देखें कि हर ध्वनि के लिए होंठ और जीभ कहाँ रखें'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label="Close Mouth Guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-10">
        <div className="max-w-2xl mx-auto space-y-5">
          {!selectedSound ? (
            /* =============================================================== */
            /* SOUND CARDS LIST (8 CATEGORIES, 24 SOUNDS)                      */
            /* =============================================================== */
            <div className="space-y-6">
              {MOUTH_GUIDE_CATEGORIES.map((cat) => {
                const soundsInCat = MOUTH_GUIDE_SOUNDS.filter((s) => s.category === cat.id);
                return (
                  <section key={cat.id} className="space-y-2.5">
                    <div className="flex items-baseline justify-between px-1">
                      <h2 className="text-sm font-extrabold text-slate-900">
                        {cat.titleEn}
                        <span className="text-slate-400 font-medium mx-1.5">·</span>
                        <span className="text-xs font-semibold text-slate-600">{cat.titleHi}</span>
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {soundsInCat.map((snd) => {
                        const stats = progressMap[snd.id];
                        return (
                          <button
                            key={snd.id}
                            type="button"
                            onClick={() => setSelectedSound(snd)}
                            className="text-left bg-white rounded-2xl p-3.5 border border-slate-200 hover:border-indigo-400 shadow-2xs active:scale-98 transition cursor-pointer flex flex-col justify-between min-h-[108px]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`w-11 h-11 rounded-xl ${cat.accentBg} ${cat.accentText} border ${cat.accentBorder} flex items-center justify-center text-lg font-black shrink-0`}
                              >
                                {snd.label}
                              </span>

                              {stats && (
                                <span
                                  className={`text-[11px] font-bold flex items-center gap-1 ${
                                    stats.lastResult === 'correct'
                                      ? 'text-emerald-700'
                                      : 'text-rose-700'
                                  }`}
                                >
                                  {stats.lastResult === 'correct' ? '✓' : '↻'} {stats.practiceCount}x
                                </span>
                              )}
                            </div>

                            <div className="mt-2.5">
                              <div className="text-xs font-bold text-slate-800 truncate">
                                {snd.exampleWords.join(', ')}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {snd.voiced ? 'Voiced (Buzz)' : 'Air only'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            /* =============================================================== */
            /* SOUND PRACTICE DETAIL VIEW                                      */
            /* =============================================================== */
            <div className="space-y-4">
              {/* Robot Animation Stage */}
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
                {/* Sound Title & Example Word Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-2xl font-black shadow-xs">
                      {selectedSound.label}
                    </div>
                    <div>
                      <div className="text-base font-extrabold text-slate-900">
                        Say "{currentExampleWord}"
                      </div>
                      <div className="text-xs text-slate-500">
                        {selectedSound.voicedNote
                          ? `${selectedSound.voicedNote.en} / ${selectedSound.voicedNote.hi}`
                          : selectedSound.voiced
                          ? 'Voiced sound · Feel throat buzz'
                          : 'Voiceless sound · Air only, no throat buzz'}
                      </div>
                    </div>
                  </div>

                  {soundStats && (
                    <div className="text-xs text-slate-600 font-semibold tabular-nums">
                      Practiced {soundStats.practiceCount} {soundStats.practiceCount === 1 ? 'time' : 'times'}
                      {soundStats.lastResult === 'correct' ? ' · Last: ✓ Clear' : ' · Last: Try again'}
                    </div>
                  )}
                </div>

                {/* Example Words Tabs */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-500">Example words:</span>
                  {selectedSound.exampleWords.map((w, idx) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setSelectedWordIdx(idx);
                        setAttemptResult(null);
                        setHeardText('');
                      }}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm font-bold border transition cursor-pointer ${
                        selectedWordIdx === idx
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>

                {/* Large Robot Front + Side Views */}
                <MouthGuideRobot
                  sound={selectedSound}
                  activeStep={activeStep}
                  isPlaying={isPlayingAnim}
                  isSlow={isSlowAnim}
                  celebrating={attemptResult === 'correct'}
                />

                {/* Play & Slow Buttons */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handlePlayGuide('normal')}
                    className="min-h-[48px] py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-98 transition cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Play</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePlayGuide('slow')}
                    className="min-h-[48px] py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-98 transition cursor-pointer"
                  >
                    <Gauge className="w-4 h-4" />
                    <span>Slow</span>
                  </button>
                </div>
              </div>

              {/* 3 Simple Animated Steps with Replay Step Buttons */}
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  3 Easy Steps · 3 आसान कदम
                </h3>

                {/* Step 1: Lips Shape */}
                <div
                  className={`p-3.5 rounded-2xl border transition ${
                    activeStep === 1
                      ? 'bg-indigo-50 border-indigo-400'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-extrabold text-indigo-800">
                      Step 1 – Lips shape · होंठ कैसे रखें
                    </span>
                    <button
                      type="button"
                      onClick={() => handleReplayStep(1)}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Replay step</span>
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                    {selectedSound.steps.step1Lips.hi}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    {selectedSound.steps.step1Lips.en}
                  </p>
                </div>

                {/* Step 2: Tongue Position */}
                <div
                  className={`p-3.5 rounded-2xl border transition ${
                    activeStep === 2
                      ? 'bg-cyan-50 border-cyan-400'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-extrabold text-cyan-800">
                      Step 2 – Tongue position · जीभ कहाँ रखें
                    </span>
                    <button
                      type="button"
                      onClick={() => handleReplayStep(2)}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-cyan-200 text-cyan-800 hover:bg-cyan-100 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Replay step</span>
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                    {selectedSound.steps.step2Tongue.hi}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    {selectedSound.steps.step2Tongue.en}
                  </p>
                </div>

                {/* Step 3: Air / Voice */}
                <div
                  className={`p-3.5 rounded-2xl border transition ${
                    activeStep === 3
                      ? 'bg-amber-50 border-amber-400'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-extrabold text-amber-800">
                      Step 3 – Air / voice · हवा और आवाज़
                    </span>
                    <button
                      type="button"
                      onClick={() => handleReplayStep(3)}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Replay step</span>
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                    {selectedSound.steps.step3AirVoice.hi}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    {selectedSound.steps.step3AirVoice.en}
                  </p>
                </div>
              </div>

              {/* Try It Yourself: "Ab tum bolo" */}
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Try it yourself · अब तुम बोलो
                    </h3>
                    <p className="text-xs text-slate-500">
                      Say the word <strong>"{currentExampleWord}"</strong> clearly into the mic
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartTryYourself}
                  className={`w-full min-h-[54px] py-3.5 px-4 rounded-2xl font-black text-base text-white flex items-center justify-center gap-2.5 shadow-md active:scale-98 transition cursor-pointer ${
                    isRecording
                      ? 'bg-rose-600 animate-pulse'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-5 h-5 fill-white" />
                      <span>Listening ({recordingSecLeft}s) · Tap to Check</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5" />
                      <span>Ab tum bolo ("{currentExampleWord}")</span>
                    </>
                  )}
                </button>

                {micError && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{micError}</span>
                  </div>
                )}

                {/* Result Feedback: Green (Correct) or Red (Try Again) */}
                {attemptResult && (
                  <div
                    className={`p-4 rounded-2xl border space-y-3 animate-in fade-in ${
                      attemptResult === 'correct'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                        : 'bg-rose-50 border-rose-300 text-rose-950'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-extrabold text-sm">
                      {attemptResult === 'correct' ? (
                        <>
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          <span>
                            Shabash! Bilkul sahi bola! · Correct!
                          </span>
                          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                          <span>
                            Ek baar aur koshish karo · Try again!
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs font-medium">
                      {heardText
                        ? `Heard: "${heardText}" · Expected: "${currentExampleWord}"`
                        : `Expected: "${currentExampleWord}" · Speak closer to the mic and try once more.`}
                    </p>

                    {/* Side-by-side Playback: Child's Recording vs Correct Audio */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handlePlayChildRecording}
                        disabled={!childAudioUrl}
                        className="min-h-[44px] py-2 px-3 rounded-xl bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4 text-indigo-600" />
                        <span>{isPlayingChildAudio ? 'Playing...' : 'Your Voice'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handlePlayCorrectExample}
                        className="min-h-[44px] py-2 px-3 rounded-xl bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4 text-emerald-600" />
                        <span>Correct Audio</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
