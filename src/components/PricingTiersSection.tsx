import React from 'react';
import { Check, ChevronRight, Flame, Star } from 'lucide-react';
import {
  COMMISSION_TIERS,
  formatWholeRupees,
  type TierId,
} from '../utils/affiliateEngine';

export interface PackShowcaseConfig {
  tierId: TierId;
  authPackId: string;
  heading: string;
  badgeText?: string;
  badgeVariant?: 'popular' | 'best-value';
  ctaLabel: string;
  features: string[];
}

export const PACK_SHOWCASE_CONFIGS: PackShowcaseConfig[] = [
  {
    tierId: 'startup',
    authPackId: 'digital-marketing',
    heading: 'STARTUP',
    ctaLabel: 'Get Startup Pack',
    features: [
      'Digital Marketing & Meta Ads',
      'Meta Ads, OLX & LinkedIn Outreach',
      '55% Affiliate Commission Rights',
      'ISO Verified Course Certificate',
    ],
  },
  {
    tierId: 'standard',
    authPackId: 'ai-content-creation',
    heading: 'STANDARD',
    ctaLabel: 'Get Standard Pack',
    features: [
      'Everything in Startup Pack',
      'AI & Content Creation (5 Modules)',
      'Prompt Engineering & Video Workflows',
      '59% Commission + Community Support',
    ],
  },
  {
    tierId: 'creator',
    authPackId: 'ui-ux-figma',
    heading: 'CREATOR WAVE',
    ctaLabel: 'Enroll in Creator Wave',
    features: [
      'Everything in Standard Pack',
      'UI/UX Design & Figma Mastery',
      'App & Web Wireframing Projects',
      '63% Commission + Study Guides',
      'Verified Portfolio Credential',
    ],
  },
  {
    tierId: 'pro',
    authPackId: 'sales-business',
    heading: 'PRO',
    badgeText: 'MOST POPULAR',
    badgeVariant: 'popular',
    ctaLabel: 'Enroll in Pro',
    features: [
      'Everything in Creator Wave',
      'Full Stack Web Development (MERN)',
      'System Design & Live Deployment',
      '67% Commission + 5% Override',
      'Priority VIP Mentor Support',
    ],
  },
  {
    tierId: 'premium',
    authPackId: 'full-stack-web',
    heading: 'PREMIUM',
    badgeText: 'BEST VALUE \u2022 TOP TIER',
    badgeVariant: 'best-value',
    ctaLabel: 'Enroll in Premium',
    features: [
      'All 5 Flagship Skill Courses',
      'Sales & Business High-Ticket Closing',
      '71% Commission (₹14,199/sale)',
      '2-Referral Instant Bank Payout',
      '1-on-1 Guidance & Founder Circle',
    ],
  },
];

interface PricingTiersSectionProps {
  highlightedPackId?: string | null;
  onSignUpWithPack: (packId: string) => void;
}

export const PricingTiersSection: React.FC<PricingTiersSectionProps> = ({
  highlightedPackId = null,
  onSignUpWithPack,
}) => {
  return (
    <section
      id="pricing"
      aria-label="Skill Packs and Commission Tiers"
      className="relative py-5 sm:py-8 lg:py-10 bg-[#080c09]"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Mobile Horizontal Swipe Cue */}
        <div className="flex items-center justify-between lg:hidden mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Skill Packs &amp; Pricing
          </span>
          <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400 whitespace-nowrap">
            <span>Swipe</span>
            <ChevronRight className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          </span>
        </div>

        {/* Horizontal side-scrollable row on mobile/tablet; 5-column side-by-side grid on desktop */}
        <div className="flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-3.5 pt-4 pb-2 -mx-4 px-4 lg:mx-0 lg:px-0 lg:grid lg:grid-cols-5 lg:overflow-visible items-stretch no-scrollbar">
          {PACK_SHOWCASE_CONFIGS.map((cfg) => {
            const tier =
              COMMISSION_TIERS.find((t) => t.id === cfg.tierId) ?? COMMISSION_TIERS[0];
            const isPro = cfg.tierId === 'pro';
            const isPremium = cfg.tierId === 'premium';
            const isHighlighted = highlightedPackId === cfg.authPackId;

            const cardBorderClass = isPro
              ? 'border-2 border-[#22c55e] bg-[#0e1912] shadow-[0_0_32px_rgba(34,197,94,0.20)]'
              : isHighlighted
                ? 'border-2 border-emerald-400 bg-[#101813] shadow-[0_0_24px_rgba(52,211,153,0.18)]'
                : isPremium
                  ? 'border border-amber-400/35 bg-[#111612] hover:border-amber-400/60'
                  : 'border border-white/[0.10] bg-[#101612] hover:border-emerald-500/40';

            return (
              <article
                key={cfg.tierId}
                data-tier-id={cfg.tierId}
                className={`relative w-[258px] sm:w-[272px] lg:w-auto shrink-0 snap-start rounded-2xl p-4 sm:p-5 flex flex-col transition-all duration-200 ${cardBorderClass}`}
              >
                {cfg.badgeText && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap z-10">
                    <span
                      className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase shadow-sm ${
                        cfg.badgeVariant === 'popular'
                          ? 'bg-gradient-to-r from-[#facc15] to-[#22c55e] text-[#05140a]'
                          : 'bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] text-[#140d02]'
                      }`}
                    >
                      {cfg.badgeVariant === 'popular' ? (
                        <Flame className="w-3 h-3 fill-orange-500 text-orange-600 shrink-0" aria-hidden="true" />
                      ) : (
                        <Star className="w-3 h-3 fill-amber-950 text-amber-950 shrink-0" aria-hidden="true" />
                      )}
                      <span>{cfg.badgeText}</span>
                    </span>
                  </div>
                )}

                {/* Tier Heading & Price */}
                <div className="text-center pt-1">
                  <h2
                    className={`text-[13px] font-extrabold tracking-[0.12em] uppercase ${
                      isPro
                        ? 'text-[#4ade80]'
                        : isPremium
                          ? 'text-amber-300'
                          : 'text-slate-100'
                    }`}
                  >
                    {cfg.heading}
                  </h2>

                  <p
                    className="mt-2 text-[28px] xl:text-[31px] font-extrabold text-white leading-none tabular-nums tracking-tight"
                    style={{ fontFamily: 'var(--font-sans)' }}
                  >
                    {formatWholeRupees(tier.packagePrice)}
                  </p>

                  <p className="mt-1 text-[11px] text-slate-400">One-Time Payment</p>
                </div>

                {/* Commission & Referral Earning Strip */}
                <div
                  className={`mt-3.5 py-2 px-2.5 rounded-xl border text-center ${
                    isPro
                      ? 'bg-emerald-500/[0.10] border-emerald-500/30'
                      : isPremium
                        ? 'bg-amber-500/[0.08] border-amber-400/25'
                        : 'bg-white/[0.03] border-white/[0.07]'
                  }`}
                >
                  <p
                    className={`text-xs font-extrabold tracking-wide uppercase tabular-nums ${
                      isPro
                        ? 'text-[#4ade80]'
                        : isPremium
                          ? 'text-amber-300'
                          : 'text-amber-400'
                    }`}
                  >
                    {tier.commissionPercent}% COMMISSION
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                    Earn {formatWholeRupees(tier.perReferralAmount)} / referral
                  </p>
                </div>

                {/* Course Content & Benefits List */}
                <ul className="mt-4 space-y-2.5 flex-1">
                  {cfg.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2 text-xs text-slate-200/95 leading-snug"
                    >
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          isPro
                            ? 'text-[#4ade80]'
                            : isPremium
                              ? 'text-amber-400'
                              : 'text-[#22c55e]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* Primary Enrollment CTA */}
                <div className="mt-5 pt-1">
                  <button
                    type="button"
                    onClick={() => onSignUpWithPack(cfg.authPackId)}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      isPro
                        ? 'bg-[#22c55e] hover:bg-[#16a34a] text-[#031408] shadow-[0_0_22px_rgba(34,197,94,0.38)]'
                        : isPremium
                          ? 'bg-white/[0.07] hover:bg-amber-400 hover:text-[#140d02] border border-amber-400/35 text-white'
                          : 'bg-white/[0.05] hover:bg-white/[0.12] border border-white/15 text-white'
                    }`}
                  >
                    {cfg.ctaLabel}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
