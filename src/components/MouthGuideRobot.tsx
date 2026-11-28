import React from 'react';
import { MouthGuideSound, LipShapeType, TonguePositionType } from '../data/mouthGuideData';

export type MouthGuideActiveStep = 0 | 1 | 2 | 3; // 0 = overview/idle, 1 = lips, 2 = tongue, 3 = air/voice

interface MouthGuideRobotProps {
  sound: MouthGuideSound;
  activeStep: MouthGuideActiveStep;
  isPlaying: boolean;
  isSlow?: boolean;
  celebrating?: boolean; // Robot blinks & smiles after a correct attempt
}

function getFrontLipPath(shape: LipShapeType, isPlaying: boolean): {
  outerMouthPath: string;
  innerMouthPath: string;
  showTopTeeth: boolean;
  showTeethOnLip: boolean;
  showTongueTipFront: boolean;
} {
  switch (shape) {
    case 'closed_press':
      return {
        outerMouthPath: isPlaying
          ? 'M 42 74 Q 60 77 78 74 Q 60 80 42 74 Z'
          : 'M 41 75 Q 60 75 79 75 Q 60 76 41 75 Z',
        innerMouthPath: isPlaying ? 'M 46 75 Q 60 78 74 75 Z' : '',
        showTopTeeth: false,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'rounded_tight':
      return {
        outerMouthPath: 'M 52 74 A 8 8 0 1 0 68 74 A 8 8 0 1 0 52 74 Z',
        innerMouthPath: 'M 55 74 A 5 5 0 1 0 65 74 A 5 5 0 1 0 55 74 Z',
        showTopTeeth: false,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'teeth_on_lip':
      return {
        outerMouthPath: 'M 42 73 Q 60 70 78 73 Q 78 82 60 82 Q 42 82 42 73 Z',
        innerMouthPath: 'M 45 74 Q 60 73 75 74 Q 74 79 60 79 Q 46 79 45 74 Z',
        showTopTeeth: false,
        showTeethOnLip: true,
        showTongueTipFront: false,
      };
    case 'teeth_parted_tongue':
      return {
        outerMouthPath: 'M 42 73 Q 60 69 78 73 Q 77 83 60 83 Q 43 83 42 73 Z',
        innerMouthPath: 'M 45 74 Q 60 72 75 74 Q 74 80 60 80 Q 46 80 45 74 Z',
        showTopTeeth: true,
        showTeethOnLip: false,
        showTongueTipFront: true,
      };
    case 'smile_narrow':
      return {
        outerMouthPath: 'M 39 72 Q 60 69 81 72 Q 80 80 60 81 Q 40 80 39 72 Z',
        innerMouthPath: 'M 42 73 Q 60 71 78 73 Q 77 78 60 78 Q 43 78 42 73 Z',
        showTopTeeth: true,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'rounded_push':
      return {
        outerMouthPath: 'M 48 73 Q 60 66 72 73 Q 72 84 60 84 Q 48 84 48 73 Z',
        innerMouthPath: 'M 51 74 Q 60 69 69 74 Q 69 81 60 81 Q 51 81 51 74 Z',
        showTopTeeth: false,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'open_wide':
      return {
        outerMouthPath: 'M 41 70 Q 60 67 79 70 Q 79 88 60 89 Q 41 88 41 70 Z',
        innerMouthPath: 'M 44 71 Q 60 69 76 71 Q 76 85 60 86 Q 44 85 44 71 Z',
        showTopTeeth: true,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'wide_mid':
      return {
        outerMouthPath: 'M 40 71 Q 60 68 80 71 Q 79 84 60 85 Q 41 84 40 71 Z',
        innerMouthPath: 'M 43 72 Q 60 70 77 72 Q 76 81 60 82 Q 44 81 43 72 Z',
        showTopTeeth: true,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'smile_high':
      return {
        outerMouthPath: 'M 38 71 Q 60 70 82 71 Q 80 81 60 82 Q 40 81 38 71 Z',
        innerMouthPath: 'M 41 72 Q 60 72 79 72 Q 78 78 60 79 Q 42 78 41 72 Z',
        showTopTeeth: true,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'round_open':
      return {
        outerMouthPath: 'M 48 74 A 12 11 0 1 0 72 74 A 12 11 0 1 0 48 74 Z',
        innerMouthPath: 'M 51 74 A 9 8 0 1 0 69 74 A 9 8 0 1 0 51 74 Z',
        showTopTeeth: false,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
    case 'relaxed_open':
    case 'neutral_parted':
    default:
      return {
        outerMouthPath: 'M 43 72 Q 60 69 77 72 Q 76 83 60 83 Q 44 83 43 72 Z',
        innerMouthPath: 'M 46 73 Q 60 71 74 73 Q 73 80 60 80 Q 47 80 46 73 Z',
        showTopTeeth: true,
        showTeethOnLip: false,
        showTongueTipFront: false,
      };
  }
}

function getSideTonguePath(pos: TonguePositionType): string {
  // Side cross-section: face points LEFT (x=36 is lips/teeth, x=112 is throat)
  switch (pos) {
    case 'between_teeth':
      // Tip pokes forward right between upper and lower front teeth (x=31)
      return 'M 105 90 Q 82 72 58 72 Q 40 72 30 70 Q 34 77 50 78 Q 76 80 94 94 Z';
    case 'tip_behind_top_teeth':
      // Tip goes UP behind the top teeth ridge (x=47, y=57)
      return 'M 105 90 Q 82 76 62 72 Q 52 63 48 56 Q 53 60 57 72 Q 75 80 94 94 Z';
    case 'tip_near_ridge_groove':
      // Tip lifted near top teeth ridge leaving a small air gap
      return 'M 105 90 Q 82 75 62 70 Q 52 64 49 61 Q 54 66 59 74 Q 76 81 94 94 Z';
    case 'blade_raised_palate':
      // Middle blade lifted toward hard palate
      return 'M 105 90 Q 86 68 66 60 Q 52 62 46 72 Q 60 77 94 94 Z';
    case 'back_raised':
      // Back of tongue raised up to touch soft palate (x=82, y=56)
      return 'M 105 90 Q 95 62 82 55 Q 68 62 56 78 Q 48 80 46 80 Q 64 84 94 94 Z';
    case 'curled_back_r':
      // Tongue tip curled upward & slightly back, NOT touching roof
      return 'M 105 90 Q 86 73 68 65 Q 58 61 60 66 Q 54 74 47 78 Q 68 82 94 94 Z';
    case 'back_slight_up_w':
      // Tip low, back slightly raised
      return 'M 105 90 Q 90 68 74 68 Q 58 75 45 81 Q 68 85 94 94 Z';
    case 'high_front_i':
      // High front vowel
      return 'M 105 90 Q 84 74 64 63 Q 50 66 44 76 Q 66 82 94 94 Z';
    case 'mid_front_e':
      return 'M 105 90 Q 84 76 64 68 Q 50 71 44 79 Q 66 84 94 94 Z';
    case 'low_back_o':
      return 'M 105 90 Q 92 75 76 76 Q 58 82 46 84 Q 68 87 94 94 Z';
    case 'mid_relaxed_u':
      return 'M 105 90 Q 84 74 64 74 Q 50 77 45 82 Q 66 86 94 94 Z';
    case 'low_flat_a':
    case 'flat_rest':
    default:
      return 'M 105 90 Q 82 78 62 79 Q 48 81 44 83 Q 66 87 94 94 Z';
  }
}

export const MouthGuideRobot: React.FC<MouthGuideRobotProps> = ({
  sound,
  activeStep,
  isPlaying,
  isSlow = false,
  celebrating = false,
}) => {
  const frontInfo = getFrontLipPath(sound.lipShape, isPlaying);
  const tonguePath = getSideTonguePath(sound.tonguePos);
  const animDuration = isSlow ? '1.6s' : '0.95s';

  const highlightLips = activeStep === 1;
  const highlightTongue = activeStep === 2;
  const highlightAirVoice = activeStep === 3;

  return (
    <div className="grid grid-cols-2 gap-3 w-full">
      {/* ================================================================= */}
      {/* 1. FRONT VIEW: Robot Face & Lip Shape                             */}
      {/* ================================================================= */}
      <div
        className={`relative rounded-2xl p-2.5 border transition-colors ${
          highlightLips
            ? 'bg-indigo-50/90 border-indigo-400 shadow-sm'
            : 'bg-slate-50 border-slate-200/80'
        }`}
      >
        <div className="text-[11px] font-bold text-slate-600 text-center mb-1">
          Front View · Lips
        </div>

        <svg
          viewBox="0 0 120 116"
          className="w-full max-w-[165px] mx-auto overflow-visible"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={`Robot front view showing lip shape for ${sound.label}`}
        >
          <defs>
            <linearGradient id="mgBodyGrad" x1="20" y1="20" x2="100" y2="110" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
            <linearGradient id="mgVisorGrad" x1="30" y1="30" x2="90" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>

          {/* Antenna (matching BuddyMascot) */}
          <line x1="60" y1="10" x2="60" y2="23" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
          <rect x="56" y="20" width="8" height="3" rx="1.5" fill="#64748b" />
          <circle cx="60" cy="9" r="5" fill={celebrating ? '#f59e0b' : '#38bdf8'} />
          <circle cx="60" cy="9" r="1.8" fill="#ffffff" />

          {/* Ear nodes */}
          <rect x="14" y="44" width="7" height="18" rx="3.5" fill="#475569" />
          <rect x="15" y="47" width="5" height="12" rx="2.5" fill="#38bdf8" opacity="0.85" />
          <rect x="99" y="44" width="7" height="18" rx="3.5" fill="#475569" />
          <rect x="100" y="47" width="5" height="12" rx="2.5" fill="#38bdf8" opacity="0.85" />

          {/* Robot Head */}
          <rect
            x="20"
            y="22"
            width="80"
            height="76"
            rx="22"
            fill="url(#mgBodyGrad)"
            stroke="#c7d2fe"
            strokeWidth="2"
          />

          {/* Eyes Visor */}
          <rect
            x="29"
            y="30"
            width="62"
            height="28"
            rx="10"
            fill="url(#mgVisorGrad)"
            stroke="#1e293b"
            strokeWidth="1"
          />
          <path d="M35 34 Q55 34 68 37" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.25" />

          {/* Eyes: Blink & Cheer on Celebration, friendly cyan eyes otherwise */}
          {celebrating ? (
            <g className="buddy-star-eyes">
              <path
                d="M44 40 L45.5 43.5 L49 44 L46.5 46.5 L47 50 L44 48 L41 50 L41.5 46.5 L39 44 L42.5 43.5 Z"
                fill="#fbbf24"
              />
              <path
                d="M76 40 L77.5 43.5 L81 44 L78.5 46.5 L79 50 L76 48 L73 50 L73.5 46.5 L71 44 L74.5 43.5 Z"
                fill="#fbbf24"
              />
            </g>
          ) : (
            <g>
              <g className="buddy-eye-blink">
                <circle cx="44" cy="44" r="5" fill="#38bdf8" />
                <circle cx="42.5" cy="42.5" r="1.5" fill="#ffffff" />
              </g>
              <g className="buddy-eye-blink">
                <circle cx="76" cy="44" r="5" fill="#38bdf8" />
                <circle cx="74.5" cy="42.5" r="1.5" fill="#ffffff" />
              </g>
            </g>
          )}

          {/* Cheeks */}
          <circle cx="33" cy="67" r="4" fill={celebrating ? '#f43f5e' : '#38bdf8'} opacity="0.3" />
          <circle cx="87" cy="67" r="4" fill={celebrating ? '#f43f5e' : '#38bdf8'} opacity="0.3" />

          {/* Mouth Panel Plate */}
          <rect
            x="33"
            y="62"
            width="54"
            height="29"
            rx="12"
            fill="#eef2ff"
            stroke={highlightLips ? '#4f46e5' : '#c7d2fe'}
            strokeWidth={highlightLips ? '2.5' : '1.5'}
          />

          {/* Animated Mouth Group */}
          <g
            className={isPlaying ? 'mg-mouth-pulse' : ''}
            style={{
              transformOrigin: '60px 76px',
              animationDuration: animDuration,
            }}
          >
            {celebrating ? (
              /* Happy Big Smile after correct attempt */
              <path
                d="M 42 73 Q 60 88 78 73"
                stroke="#059669"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <>
                {/* Outer Lips */}
                <path
                  d={frontInfo.outerMouthPath}
                  fill="#fb7185"
                  stroke="#e11d48"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />

                {/* Inner Mouth Cavity */}
                {frontInfo.innerMouthPath && (
                  <path d={frontInfo.innerMouthPath} fill="#1e1b4b" />
                )}

                {/* Top Teeth */}
                {frontInfo.showTopTeeth && (
                  <path
                    d="M 47 73 Q 60 72 73 73 L 72 76 Q 60 75 48 76 Z"
                    fill="#ffffff"
                  />
                )}

                {/* Top Teeth resting on Bottom Lip (for F, V) */}
                {frontInfo.showTeethOnLip && (
                  <path
                    d="M 47 72 L 73 72 L 71 78 L 49 78 Z"
                    fill="#ffffff"
                    stroke="#cbd5e1"
                    strokeWidth="0.6"
                  />
                )}

                {/* Tongue Tip peeking between teeth (for TH) */}
                {frontInfo.showTongueTipFront && (
                  <ellipse cx="60" cy="77.5" rx="9" ry="3.2" fill="#f43f5e" stroke="#be123c" strokeWidth="0.7" />
                )}
              </>
            )}
          </g>

          {/* Front Step-1 Visual Callout Ring */}
          {highlightLips && (
            <ellipse
              cx="60"
              cy="76"
              rx="23"
              ry="12"
              stroke="#4f46e5"
              strokeWidth="1.8"
              strokeDasharray="3 3"
              fill="none"
            />
          )}

          {/* Front Air Burst / Arrow on Step 3 */}
          {(highlightAirVoice || isPlaying) && !celebrating && (
            <g className="mg-air-flow" style={{ animationDuration: animDuration }}>
              <path
                d="M 54 96 L 60 103 L 66 96"
                stroke="#06b6d4"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </g>
          )}
        </svg>
      </div>

      {/* ================================================================= */}
      {/* 2. SIDE VIEW (Cross-Section): Tongue Position, Air & Throat Buzz  */}
      {/* ================================================================= */}
      <div
        className={`relative rounded-2xl p-2.5 border transition-colors ${
          highlightTongue || highlightAirVoice
            ? 'bg-cyan-50/80 border-cyan-400 shadow-sm'
            : 'bg-slate-50 border-slate-200/80'
        }`}
      >
        <div className="text-[11px] font-bold text-slate-600 text-center mb-1">
          Side View · Tongue & Air
        </div>

        <svg
          viewBox="0 0 120 116"
          className="w-full max-w-[165px] mx-auto overflow-visible"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={`Robot side cross-section showing tongue position and airflow for ${sound.label}`}
        >
          <defs>
            <linearGradient id="mgSideHead" x1="25" y1="15" x2="105" y2="95" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>

          {/* Robot Side Head Profile (Facing Left) */}
          <path
            d="M 40 24 Q 44 16 62 16 L 86 16 Q 106 16 106 38 L 106 88 Q 106 98 92 98 L 82 98 L 82 108 L 62 108 L 62 96 L 44 96 Q 36 96 36 86 L 36 80 L 42 78 L 42 64 L 35 62 Q 30 58 36 52 L 38 42 Q 38 30 40 24 Z"
            fill="url(#mgSideHead)"
            stroke="#c7d2fe"
            strokeWidth="1.5"
          />

          {/* Side Visor / Eye */}
          <rect x="43" y="27" width="20" height="14" rx="6" fill="#0f172a" />
          <circle cx="51" cy="34" r="3.5" fill="#38bdf8" />
          <circle cx="50" cy="33" r="1" fill="#ffffff" />

          {/* Cross-Section Mouth & Throat Cavity */}
          <path
            d="M 38 61 Q 48 53 68 52 Q 92 52 96 66 L 96 104 L 78 104 L 78 90 Q 52 90 38 82 L 42 74 L 42 66 Z"
            fill="#0f172a"
            stroke="#38bdf8"
            strokeWidth="1.2"
          />

          {/* Nasal Passage (highlighted clearly for M, N) */}
          <path
            d="M 39 50 Q 62 44 86 52 Q 86 56 66 52 Q 48 52 39 52 Z"
            fill={sound.airFlow === 'nasal' ? '#1e293b' : '#312e81'}
            opacity={sound.airFlow === 'nasal' ? '0.95' : '0.4'}
          />

          {/* Hard & Soft Palate Roof Reference */}
          <path
            d="M 46 58 Q 64 52 86 57"
            stroke="#94a3b8"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* Upper Front Tooth */}
          <path
            d="M 42 60 L 47 60 L 46 68 L 42 68 Z"
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth="0.6"
          />

          {/* Lower Front Tooth */}
          <path
            d="M 42 78 L 47 78 L 46 84 L 42 84 Z"
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth="0.6"
          />

          {/* Upper & Lower Lips (Side profile) */}
          <circle cx="38" cy="62" r="3.5" fill="#fb7185" />
          <circle
            cx={sound.lipShape === 'teeth_on_lip' ? '43' : '38'}
            cy="80"
            r="3.5"
            fill="#fb7185"
          />

          {/* ANIMATED TONGUE */}
          <path
            d={tonguePath}
            fill="#f43f5e"
            stroke={highlightTongue ? '#fef08a' : '#fda4af'}
            strokeWidth={highlightTongue ? '2' : '1'}
            className={isPlaying || highlightTongue ? 'mg-tongue-move' : ''}
            style={{
              transformOrigin: '80px 84px',
              animationDuration: animDuration,
            }}
          />

          {/* Step 2 Tongue Target Dot */}
          {highlightTongue && (
            <circle cx="52" cy="60" r="3" fill="#fef08a" className="animate-ping" />
          )}

          {/* ANIMATED AIR ARROWS (Step 3 or Playing) */}
          {(highlightAirVoice || isPlaying) && (
            <g className="mg-air-flow" style={{ animationDuration: animDuration }}>
              {sound.airFlow === 'nasal' ? (
                /* Nasal Air Flow exiting nose for M and N */
                <g>
                  <path
                    d="M 70 49 Q 52 46 30 48"
                    stroke="#22d3ee"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray="4 3"
                  />
                  <path
                    d="M 28 48 L 16 48 M 20 44 L 15 48 L 20 52"
                    stroke="#22d3ee"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              ) : (
                /* Oral Air Flow exiting mouth */
                <g>
                  <path
                    d="M 65 70 Q 45 70 28 70"
                    stroke="#22d3ee"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={sound.airFlow === 'puff' || sound.airFlow === 'gentle_voice_puff' ? 'none' : '4 3'}
                  />
                  <path
                    d="M 26 70 L 11 70 M 16 65 L 10 70 L 16 75"
                    stroke="#22d3ee"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {(sound.airFlow === 'stream' || sound.airFlow === 'voiced_stream') && (
                    <path
                      d="M 24 64 L 14 62 M 24 76 L 14 78"
                      stroke="#38bdf8"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      opacity="0.8"
                    />
                  )}
                </g>
              )}
            </g>
          )}

          {/* THROAT BUZZ INDICATOR FOR VOICED SOUNDS */}
          {sound.voiced && (
            <g
              className={highlightAirVoice || isPlaying ? 'mg-throat-buzz' : ''}
              style={{ transformOrigin: '87px 98px' }}
            >
              <circle
                cx="87"
                cy="98"
                r="8"
                fill={highlightAirVoice || isPlaying ? '#f59e0b' : '#475569'}
                opacity="0.95"
              />
              <path
                d="M 83 98 L 85 95 L 87 101 L 89 95 L 91 98"
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {(highlightAirVoice || isPlaying) && (
                <text
                  x="100"
                  y="102"
                  fill="#b45309"
                  fontSize="8"
                  fontWeight="800"
                >
                  BUZZ
                </text>
              )}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
