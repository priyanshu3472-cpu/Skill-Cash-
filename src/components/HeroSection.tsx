import React from 'react';
import { ArrowRight, Check, Lock, Plus, Star } from 'lucide-react';

interface HeroSectionProps {
  onNavigateAuth: (mode: 'login' | 'signup') => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onNavigateAuth }) => {
  return (
    <section id="hero" className="relative overflow-hidden pt-8 pb-10 sm:pt-12 sm:pb-14 lg:pt-14 lg:pb-16">
      {/* Background atmospheric glow + right-side emerald grid */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_0%,rgba(34,197,94,0.18),transparent_70%)] lg:bg-[radial-gradient(ellipse_48%_52%_at_76%_36%,rgba(34,197,94,0.18),transparent_70%)]"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 hero-grid-mask hidden lg:block" aria-hidden="true" />

      <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Column (Hero Copy) */}
          <div className="lg:col-span-7 text-center lg:text-left">
            {/* Top Kicker Badge */}
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-emerald-950/70 border border-emerald-500/30 text-[9.5px] sm:text-xs font-semibold tracking-wider text-emerald-400 uppercase mb-4 sm:mb-5 whitespace-nowrap max-w-full">
              <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-emerald-400 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">
                INDIA&apos;S #1 SKILLS &amp; AFFILIATE PLATFORM - ADMISSIONS OPEN BATCH 2026
              </span>
              <span className="sm:hidden truncate">
                INDIA&apos;S #1 SKILLS &amp; AFFILIATE PLATFORM &bull; BATCH 2026
              </span>
            </div>

            {/* Condensed Bold Headline */}
            <h1
              className="font-bold uppercase tracking-tight text-white leading-[0.98] text-[28px] sm:text-[54px] lg:text-[62px] max-w-2xl mx-auto lg:mx-0"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              LEARN <span className="text-[#22c55e]">HIGH-INCOME SKILLS</span> &amp;
              <br />
              EARN UP TO <span className="text-[#22c55e]">71% COMMISSION</span>
            </h1>

            {/* Subtitle */}
            <p className="mt-3.5 sm:mt-5 text-[13px] sm:text-base text-slate-300/90 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Master 25+ High-Demand Skills — Video Editing, Meta Ads, Personal Branding, Sales &amp;
              Follow-up. Build your business, refer learners, and unlock direct bank payouts.
            </p>

            {/* Primary & Secondary CTA Buttons */}
            <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <button
                type="button"
                onClick={() => onNavigateAuth('signup')}
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#031408] font-bold text-sm sm:text-base transition-all shadow-[0_0_26px_rgba(34,197,94,0.35)] cursor-pointer whitespace-nowrap"
              >
                <span>Sign Up Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateAuth('login')}
                className="inline-flex items-center justify-center px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg bg-[#121714] hover:bg-[#18201b] border border-white/15 hover:border-white/30 text-white font-semibold text-sm sm:text-base transition-all cursor-pointer whitespace-nowrap"
              >
                Login
              </button>
            </div>

            {/* Trust Strip - Desktop */}
            <div className="mt-6 hidden sm:flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>4.9/5 Student Rating (55,000+ Learners)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                <span>ISO Certified Platform</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                <span>Instant 2-Referral Payout System</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                <span>UPI &amp; NetBanking Secure</span>
              </span>
            </div>

            {/* Trust Strip - Mobile (matching phone screenshot) */}
            <div className="mt-4 flex sm:hidden flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[10px] text-slate-400 whitespace-nowrap">
              <span className="inline-flex items-center gap-1">
                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                <span>4.9/5 Rating (55k+ Learners)</span>
              </span>
              <span aria-hidden="true">&bull;</span>
              <span>ISO Certified</span>
              <span aria-hidden="true">&bull;</span>
              <span>Instant Payouts</span>
              <span aria-hidden="true">&bull;</span>
              <span>UPI Secure</span>
            </div>
          </div>

          {/* Right Column: Desktop Earning Dashboard Preview Card */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="rounded-2xl bg-[#101612]/90 border border-white/[0.1] shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-5 backdrop-blur-md">
              {/* macOS Window Bar */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" />
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium text-slate-300">
                  <Plus className="w-3 h-3 text-emerald-400" />
                  <span>All Earnings</span>
                </span>
              </div>

              <p className="text-sm font-semibold text-white mb-3.5">Earning Dashboard Preview</p>

              {/* Dashboard Inner Grid */}
              <div className="grid grid-cols-12 gap-3">
                {/* Left Stats + Live Chart */}
                <div className="col-span-7 flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#0a0f0c] border border-white/[0.07] p-3">
                      <p className="text-[11px] text-slate-400">Active Students:</p>
                      <p className="mt-1 text-xl font-bold text-white tabular-nums">2</p>
                    </div>
                    <div className="rounded-xl bg-[#0a0f0c] border border-white/[0.07] p-3">
                      <p className="text-[11px] text-slate-400">Most Students:</p>
                      <p className="mt-1 text-xl font-bold text-white tabular-nums">4</p>
                    </div>
                  </div>

                  {/* Live Income Area Chart */}
                  <div className="rounded-xl bg-[#0a0f0c] border border-white/[0.07] p-3 flex-1 flex flex-col justify-between">
                    <p className="text-[11px] font-medium text-slate-300 mb-2">Live Income</p>
                    <div className="relative h-28 w-full">
                      <svg viewBox="0 0 240 96" className="w-full h-full overflow-visible" aria-hidden="true">
                        <defs>
                          <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.38" />
                            <stop offset="100%" stopColor="#22c55e" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>
                        {/* Horizontal grid lines */}
                        <line x1="0" y1="22" x2="240" y2="22" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                        <line x1="0" y1="50" x2="240" y2="50" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                        <line x1="0" y1="78" x2="240" y2="78" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />

                        <path
                          d="M4 80 C 32 76, 48 64, 72 68 C 98 72, 118 46, 146 52 C 172 58, 198 22, 236 16 L 236 92 L 4 92 Z"
                          fill="url(#incomeGrad)"
                        />
                        <path
                          d="M4 80 C 32 76, 48 64, 72 68 C 98 72, 118 46, 146 52 C 172 58, 198 22, 236 16"
                          fill="none"
                          stroke="#22c55e"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                        />
                        <circle cx="236" cy="16" r="4" fill="#4ade80" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Right Payout Panel */}
                <div className="col-span-5 rounded-xl bg-[#0a0f0c] border border-white/[0.07] p-3.5 flex flex-col items-center justify-between text-center">
                  <p className="text-[11px] font-medium text-slate-300 self-start">Payout</p>

                  <div className="my-2 flex flex-col items-center">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shadow-[0_0_24px_rgba(34,197,94,0.22)] mb-2.5">
                      <Lock className="w-5 h-5 text-[#22c55e]" />
                    </div>
                    <p
                      className="text-xl font-bold text-[#22c55e] tabular-nums"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      ₹16,000
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">Locked → Released</p>
                  </div>

                  {/* Learner Avatars +5 */}
                  <div className="flex items-center justify-center -space-x-2 pt-2">
                    {[
                      { bg: 'bg-emerald-700', initials: 'AK' },
                      { bg: 'bg-amber-700', initials: 'RS' },
                      { bg: 'bg-sky-700', initials: 'PM' },
                      { bg: 'bg-rose-700', initials: 'NV' },
                    ].map((av) => (
                      <span
                        key={av.initials}
                        className={`w-7 h-7 rounded-full ${av.bg} border-2 border-[#0a0f0c] flex items-center justify-center text-[9px] font-bold text-white`}
                      >
                        {av.initials}
                      </span>
                    ))}
                    <span className="w-7 h-7 rounded-full bg-white/15 border-2 border-[#0a0f0c] flex items-center justify-center text-[10px] font-bold text-white">
                      +5
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
