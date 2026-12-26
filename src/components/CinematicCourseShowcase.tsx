import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Globe,
  Layers,
  Layout,
  LineChart,
  PhoneCall,
  Rocket,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { CINEMATIC_COURSES, type CinematicCourse, type FloatingBadge } from '../data/courses';
import { formatSlideCounter, getNextSlideIndex, getPrevSlideIndex } from '../utils/authValidation';

interface CinematicCourseShowcaseProps {
  activeSlide: number;
  onChangeSlide: (index: number) => void;
  onSignUpWithPack: (packId: string) => void;
}

const renderBadgeIcon = (icon: FloatingBadge['icon'], accentHex: string) => {
  const style = { color: accentHex };
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (icon) {
    case 'target':
      return <Target className={cls} style={style} />;
    case 'chart':
      return <LineChart className={cls} style={style} />;
    case 'share':
      return <Share2 className={cls} style={style} />;
    case 'rocket':
      return <Rocket className={cls} style={style} />;
    case 'cpu':
      return <Cpu className={cls} style={style} />;
    case 'video':
      return <Video className={cls} style={style} />;
    case 'sparkles':
      return <Sparkles className={cls} style={style} />;
    case 'layers':
      return <Layers className={cls} style={style} />;
    case 'layout':
      return <Layout className={cls} style={style} />;
    case 'briefcase':
      return <Briefcase className={cls} style={style} />;
    case 'zap':
      return <Zap className={cls} style={style} />;
    case 'check':
      return <CheckCircle2 className={cls} style={style} />;
    case 'phone':
      return <PhoneCall className={cls} style={style} />;
    case 'users':
      return <Users className={cls} style={style} />;
    case 'shield':
      return <ShieldCheck className={cls} style={style} />;
    case 'code':
      return <Code2 className={cls} style={style} />;
    case 'server':
      return <Server className={cls} style={style} />;
    case 'globe':
      return <Globe className={cls} style={style} />;
  }
};

const renderCenterpieceArtwork = (course: CinematicCourse) => {
  switch (course.iconType) {
    case 'megaphone':
      return (
        <svg viewBox="0 0 180 140" className="w-36 h-28 sm:w-44 sm:h-32 drop-shadow-[0_12px_28px_rgba(34,197,94,0.4)]" aria-hidden="true">
          <defs>
            <linearGradient id="megaBody" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="55%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#065f46" />
            </linearGradient>
          </defs>
          {/* Floating analytics mini screen behind megaphone */}
          <rect x="22" y="16" width="76" height="52" rx="8" fill="#0c1f14" stroke="#34d399" strokeOpacity="0.5" strokeWidth="1.5" />
          <path d="M32 54 L48 40 L60 46 L86 24" stroke="#4ade80" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <rect x="32" y="57" width="12" height="5" rx="2" fill="#22c55e" fillOpacity="0.45" />
          <rect x="49" y="57" width="20" height="5" rx="2" fill="#22c55e" fillOpacity="0.25" />
          {/* 3D Megaphone */}
          <path d="M74 68 L138 38 L138 112 L74 86 Z" fill="url(#megaBody)" stroke="#bbf7d0" strokeOpacity="0.55" strokeWidth="1.5" />
          <ellipse cx="138" cy="75" rx="11" ry="37" fill="#064e3b" stroke="#6ee7b7" strokeWidth="2" />
          <rect x="52" y="66" width="24" height="22" rx="6" fill="#14532d" stroke="#4ade80" strokeWidth="1.5" />
          <path d="M62 88 L68 116 L80 114 L74 88" fill="#065f46" stroke="#34d399" strokeWidth="1.5" />
          {/* Signal waves */}
          <path d="M155 58 C163 68, 163 82, 155 92" stroke="#4ade80" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M164 48 C175 63, 175 87, 164 102" stroke="#4ade80" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'brain':
      return (
        <svg viewBox="0 0 180 140" className="w-36 h-28 sm:w-44 sm:h-32 drop-shadow-[0_12px_28px_rgba(168,85,247,0.45)]" aria-hidden="true">
          <defs>
            <radialGradient id="brainCore" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#e9d5ff" />
              <stop offset="50%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#3b0764" />
            </radialGradient>
          </defs>
          <circle cx="90" cy="70" r="46" fill="url(#brainCore)" fillOpacity="0.24" stroke="#c084fc" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Stylized neural brain lobes */}
          <path
            d="M88 32 C68 32, 54 46, 54 64 C46 69, 44 82, 52 91 C54 104, 68 112, 84 108 L88 108 Z"
            fill="#581c87"
            fillOpacity="0.7"
            stroke="#d8b4fe"
            strokeWidth="2"
          />
          <path
            d="M92 32 C112 32, 126 46, 126 64 C134 69, 136 82, 128 91 C126 104, 112 112, 96 108 L92 108 Z"
            fill="#6b21a8"
            fillOpacity="0.7"
            stroke="#d8b4fe"
            strokeWidth="2"
          />
          {/* Circuit traces inside brain */}
          <path d="M68 58 H80 V74 H66 M112 58 H100 V78 H114 M74 92 H84 M106 92 H96" stroke="#f0abfc" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <circle cx="66" cy="58" r="3" fill="#fff" />
          <circle cx="114" cy="58" r="3" fill="#fff" />
          <circle cx="66" cy="74" r="3" fill="#e879f9" />
          <circle cx="114" cy="78" r="3" fill="#e879f9" />
          <circle cx="90" cy="70" r="5" fill="#fff" />
        </svg>
      );
    case 'figma':
      return (
        <svg viewBox="0 0 180 140" className="w-36 h-28 sm:w-44 sm:h-32 drop-shadow-[0_12px_28px_rgba(245,158,11,0.4)]" aria-hidden="true">
          {/* 3D Figma-inspired layered UI blocks */}
          <rect x="46" y="24" width="44" height="32" rx="16" fill="#fb7185" stroke="#fecdd3" strokeOpacity="0.6" strokeWidth="1.5" />
          <rect x="90" y="24" width="44" height="32" rx="16" fill="#fbbf24" stroke="#fef3c7" strokeOpacity="0.6" strokeWidth="1.5" />
          <rect x="46" y="56" width="44" height="32" rx="16" fill="#a855f7" stroke="#e9d5ff" strokeOpacity="0.6" strokeWidth="1.5" />
          <circle cx="112" cy="72" r="16" fill="#38bdf8" stroke="#e0f2fe" strokeOpacity="0.7" strokeWidth="1.5" />
          <path d="M46 104 C46 95, 53 88, 62 88 H90 V104 C90 113, 83 120, 74 120 H62 C53 120, 46 113, 46 104 Z" fill="#34d399" stroke="#d1fae5" strokeOpacity="0.6" strokeWidth="1.5" />
        </svg>
      );
    case 'handshake':
      return (
        <svg viewBox="0 0 180 140" className="w-36 h-28 sm:w-44 sm:h-32 drop-shadow-[0_12px_28px_rgba(244,63,94,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="dealGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>
          <circle cx="90" cy="70" r="46" fill="#4c0519" fillOpacity="0.55" stroke="#fb7185" strokeOpacity="0.5" strokeWidth="1.8" />
          <path d="M36 68 L62 52 L88 66 L116 48 L144 66" stroke="#fda4af" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M52 74 L76 92 C82 96, 92 96, 98 90 L124 68" stroke="url(#dealGrad)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M62 80 L76 90 M74 86 L86 94 M86 84 L96 90" stroke="#ffe4e6" strokeWidth="2.2" strokeLinecap="round" />
          <text x="90" y="38" textAnchor="middle" fill="#fecdd3" fontSize="14" fontWeight="800" fontFamily="monospace">₹ HIGH-TICKET</text>
        </svg>
      );
    case 'code':
      return (
        <svg viewBox="0 0 180 140" className="w-36 h-28 sm:w-44 sm:h-32 drop-shadow-[0_12px_28px_rgba(6,182,212,0.45)]" aria-hidden="true">
          <rect x="26" y="24" width="128" height="92" rx="12" fill="#082f49" fillOpacity="0.85" stroke="#22d3ee" strokeWidth="2" />
          <rect x="26" y="24" width="128" height="20" rx="10" fill="#0e7490" fillOpacity="0.55" />
          <circle cx="42" cy="34" r="3" fill="#fb7185" />
          <circle cx="53" cy="34" r="3" fill="#fbbf24" />
          <circle cx="64" cy="34" r="3" fill="#34d399" />
          <path d="M68 64 L52 78 L68 92" stroke="#67e8f9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M112 64 L128 78 L112 92" stroke="#67e8f9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M98 58 L82 98" stroke="#22d3ee" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
  }
};

export const CinematicCourseShowcase: React.FC<CinematicCourseShowcaseProps> = ({
  activeSlide,
  onChangeSlide,
  onSignUpWithPack,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const [direction, setDirection] = useState<'left' | 'right'>('left');

  const total = CINEMATIC_COURSES.length;
  const currentCourse = CINEMATIC_COURSES[activeSlide] ?? CINEMATIC_COURSES[0];

  useEffect(() => {
    if (isPaused) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setDirection('left');
      onChangeSlide(getNextSlideIndex(activeSlide, total));
    }, 4200);

    return () => window.clearInterval(timer);
  }, [activeSlide, isPaused, onChangeSlide, total]);

  const handleNext = () => {
    setDirection('left');
    onChangeSlide(getNextSlideIndex(activeSlide, total));
  };

  const handlePrev = () => {
    setDirection('right');
    onChangeSlide(getPrevSlideIndex(activeSlide, total));
  };

  const handleDotClick = (idx: number) => {
    setDirection(idx >= activeSlide ? 'left' : 'right');
    onChangeSlide(idx);
  };

  return (
    <section
      id="cinematic-showcase"
      aria-label="Cinematic Course Showcase"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative overflow-hidden py-10 sm:py-14 lg:py-16 border-y border-white/[0.06] bg-[#060907]"
    >
      {/* Dynamic Ambient Spotlight Glow matching active slide */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          background: `radial-gradient(ellipse 62% 58% at 50% 48%, ${currentCourse.glowRgba}, transparent 72%)`,
        }}
        aria-hidden="true"
      />

      {/* Subtle floor horizon glow */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 opacity-40"
        style={{
          background: `linear-gradient(to top, ${currentCourse.glowRgba}, transparent)`,
        }}
        aria-hidden="true"
      />

      {/* Stage Container */}
      <div className="relative max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8">
        {/* Animated Slide Wrapper (Leftward Auto-Scroll Entrance) */}
        <div
          key={`${currentCourse.id}-${activeSlide}`}
          className={`relative flex flex-col items-center justify-center min-h-[370px] sm:min-h-[450px] lg:min-h-[490px] ${
            direction === 'left' ? 'animate-cinematic-left' : 'animate-cinematic-right'
          }`}
          style={{ perspective: '1200px' }}
        >
          {/* Massive Metallic Condensed Backdrop Title */}
          <div
            className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-center px-2 z-0"
            aria-hidden="true"
          >
            <span
              className="font-extrabold uppercase tracking-tight leading-[0.88] text-[52px] sm:text-[96px] md:text-[124px] lg:text-[148px] bg-gradient-to-b from-white/95 via-slate-200/75 to-slate-500/25 bg-clip-text text-transparent drop-shadow-[0_12px_32px_rgba(0,0,0,0.9)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {currentCourse.backdropText}
            </span>
          </div>

          {/* 4 Floating Skill Badges flanking the 3D Card */}
          <div className="relative z-20 w-full max-w-[780px] mx-auto flex items-center justify-center py-12 sm:py-6">
            {/* Top Left Floating Badge */}
            <div className="animate-float-pill absolute left-0 sm:left-4 md:left-8 top-0 sm:top-8 z-30">
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-full bg-[#0d1210]/90 border border-white/15 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.6)] text-[10px] sm:text-xs font-medium text-slate-100 whitespace-nowrap">
                {renderBadgeIcon(currentCourse.badges[0].icon, currentCourse.accentHex)}
                <span>{currentCourse.badges[0].label}</span>
              </div>
            </div>

            {/* Bottom Left Floating Badge */}
            <div
              className="animate-float-pill absolute left-0 sm:left-6 md:left-10 bottom-0 sm:bottom-20 z-30"
              style={{ animationDelay: '0.8s' }}
            >
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-full bg-[#0d1210]/90 border border-white/15 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.6)] text-[10px] sm:text-xs font-medium text-slate-100 whitespace-nowrap">
                {renderBadgeIcon(currentCourse.badges[1].icon, currentCourse.accentHex)}
                <span>{currentCourse.badges[1].label}</span>
              </div>
            </div>

            {/* Top Right Floating Badge */}
            <div
              className="animate-float-pill absolute right-0 sm:right-4 md:right-8 top-0 sm:top-8 z-30"
              style={{ animationDelay: '0.4s' }}
            >
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-full bg-[#0d1210]/90 border border-white/15 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.6)] text-[10px] sm:text-xs font-medium text-slate-100 whitespace-nowrap">
                {renderBadgeIcon(currentCourse.badges[2].icon, currentCourse.accentHex)}
                <span>{currentCourse.badges[2].label}</span>
              </div>
            </div>

            {/* Bottom Right Floating Badge */}
            <div
              className="animate-float-pill absolute right-0 sm:right-6 md:right-10 bottom-0 sm:bottom-20 z-30"
              style={{ animationDelay: '1.2s' }}
            >
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-full bg-[#0d1210]/90 border border-white/15 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.6)] text-[10px] sm:text-xs font-medium text-slate-100 whitespace-nowrap">
                {renderBadgeIcon(currentCourse.badges[3].icon, currentCourse.accentHex)}
                <span>{currentCourse.badges[3].label}</span>
              </div>
            </div>

            {/* Center 3D Glass Card + Glowing Stepped Pedestal */}
            <div className="relative flex flex-col items-center justify-center z-20">
              {/* Orbiting Holographic Ring around Card */}
              <div
                className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[58%] w-[225px] h-[225px] sm:w-[300px] sm:h-[300px] rounded-full border-2 border-dashed opacity-55 animate-orbit-ring"
                style={{ borderColor: currentCourse.ringRgba }}
                aria-hidden="true"
              />

              {/* Floating 3D Glass Course Card */}
              <div
                className="animate-float-card relative w-[184px] sm:w-[238px] rounded-2xl p-3.5 sm:p-5 bg-gradient-to-b from-white/[0.11] via-[#0d1310]/90 to-[#060907]/95 backdrop-blur-xl border shadow-[0_24px_55px_rgba(0,0,0,0.85)] text-center"
                style={{
                  borderColor: currentCourse.ringRgba,
                  boxShadow: `0 22px 50px rgba(0,0,0,0.85), 0 0 36px ${currentCourse.glowRgba}`,
                }}
              >
                {/* Inner gloss specular highlight */}
                <div
                  className="pointer-events-none absolute inset-x-3 top-1.5 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
                  aria-hidden="true"
                />

                {/* Card 3D SVG Artwork */}
                <div className="flex items-center justify-center py-2 sm:py-3">
                  {renderCenterpieceArtwork(currentCourse)}
                </div>

                {/* Card Bottom Typography */}
                <div className="mt-2 pt-2.5 border-t border-white/10">
                  <p
                    className="text-sm sm:text-base font-extrabold uppercase tracking-wide text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {currentCourse.indexLabel} &bull; {currentCourse.title}
                  </p>
                  <p className="mt-1 text-[9px] sm:text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                    {currentCourse.packName} &bull; {currentCourse.priceLabel} &bull;{' '}
                    <span style={{ color: currentCourse.accentHex }}>{currentCourse.commissionLabel}</span>
                  </p>
                </div>
              </div>

              {/* 3-Tier Glowing Neon Circular Pedestal */}
              <div className="relative -mt-3 flex flex-col items-center pointer-events-none" aria-hidden="true">
                {/* Top tier */}
                <div
                  className="w-[180px] sm:w-[228px] h-5 rounded-[100%] bg-[#0e1411] border-t-2 shadow-[0_0_24px_rgba(0,0,0,0.9)]"
                  style={{
                    borderColor: currentCourse.accentHex,
                    boxShadow: `0 0 22px ${currentCourse.glowRgba}`,
                  }}
                />
                {/* Middle tier */}
                <div
                  className="-mt-2.5 w-[235px] sm:w-[300px] h-6 rounded-[100%] bg-[#0a0f0c] border-t"
                  style={{
                    borderColor: currentCourse.ringRgba,
                    boxShadow: `0 0 28px ${currentCourse.glowRgba}`,
                  }}
                />
                {/* Base tier */}
                <div
                  className="-mt-3 w-[290px] sm:w-[375px] h-7 rounded-[100%] bg-[#070a08] border-t"
                  style={{
                    borderColor: 'rgba(255,255,255,0.14)',
                    boxShadow: `0 10px 42px ${currentCourse.glowRgba}`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Controls Bar: <  [Sign Up Now ->]  >  +  01 / 05  +  Dots */}
        <div className="relative z-30 mt-2 flex flex-col items-center gap-3">
          <div className="flex items-center justify-center gap-5 sm:gap-8">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous course slide"
              className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 flex items-center justify-center text-slate-200 hover:text-white transition-all cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onSignUpWithPack(currentCourse.id)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#22c55e] hover:bg-[#16a34a] text-[#031408] font-bold text-sm transition-all shadow-[0_0_24px_rgba(34,197,94,0.35)] cursor-pointer whitespace-nowrap"
            >
              <span>Sign Up Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next course slide"
              className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 flex items-center justify-center text-slate-200 hover:text-white transition-all cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Slide Counter & Dots */}
          <div className="flex flex-col items-center gap-2">
            <p
              className="text-xs font-semibold tracking-widest text-slate-300 tabular-nums"
              style={{ fontFamily: 'var(--font-mono)' }}
              aria-live="polite"
            >
              {formatSlideCounter(activeSlide, total)}
            </p>
            <div className="flex items-center gap-2" role="tablist" aria-label="Course slides">
              {CINEMATIC_COURSES.map((c, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Show ${c.title}`}
                    onClick={() => handleDotClick(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      isActive ? 'w-5 bg-[#22c55e]' : 'w-2 bg-white/25 hover:bg-white/45'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
