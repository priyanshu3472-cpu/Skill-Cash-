import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Figma,
  Megaphone,
  Star,
  TrendingUp,
} from 'lucide-react';
import { FEATURED_COURSES, type FeaturedCourseItem } from '../data/courses';

const COURSE_TO_AUTH_PACK_ID: Record<string, string> = {
  'fc-digital': 'digital-marketing',
  'fc-ai': 'ai-content-creation',
  'fc-figma': 'ui-ux-figma',
  'fc-web': 'sales-business',
  'fc-sales': 'full-stack-web',
};

interface FeaturedCoursesSectionProps {
  onSelectCoursePack: (authPackId: string) => void;
}

const renderCourseIcon = (type: FeaturedCourseItem['iconType']) => {
  const cls = 'w-5 h-5 text-[#22c55e]';
  switch (type) {
    case 'megaphone':
      return <Megaphone className={cls} />;
    case 'cpu':
      return <Cpu className={cls} />;
    case 'code':
      return <Code2 className={cls} />;
    case 'figma':
      return <Figma className={cls} />;
    case 'trending':
      return <TrendingUp className={cls} />;
  }
};

export const FeaturedCoursesSection: React.FC<FeaturedCoursesSectionProps> = ({
  onSelectCoursePack,
}) => {
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const handleCardSelect = (course: FeaturedCourseItem, idx: number) => {
    setHighlightedIdx(idx);
    const packId = COURSE_TO_AUTH_PACK_ID[course.id] ?? 'digital-marketing';
    onSelectCoursePack(packId);
    const pricing = document.getElementById('pricing');
    if (pricing) {
      pricing.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <section id="courses" className="relative py-12 sm:py-16 lg:py-20 bg-[#080c09]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/25 text-[10px] sm:text-xs font-semibold tracking-wider text-emerald-400 uppercase mb-3">
            <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" />
            <span className="hidden md:inline">POPULAR PROGRAMS</span>
            <span className="md:hidden">FEATURED COURSES</span>
          </div>

          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight">
            <span className="hidden md:inline">Featured Courses</span>
            <span className="md:hidden">Explore High-Demand Skills</span>
          </h2>

          <p className="mt-2 text-xs sm:text-sm text-slate-400">
            <span className="hidden md:inline">
              Explore high-demand, platform-hosted skill courses led by industry experts
            </span>
            <span className="md:hidden">
              Platform-hosted courses led by industry experts
            </span>
          </p>
        </div>

        {/* Desktop 5-Card Horizontal Row with Arrows & Dots */}
        <div className="hidden md:block mt-10">
          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setHighlightedIdx((prev) => (prev - 1 + FEATURED_COURSES.length) % FEATURED_COURSES.length)
              }
              aria-label="Previous featured course"
              className="w-9 h-9 rounded-full bg-white/[0.04] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-5 gap-3.5 flex-1">
              {FEATURED_COURSES.map((course, idx) => {
                const isSelected = idx === highlightedIdx;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => handleCardSelect(course, idx)}
                    className={`group text-left rounded-2xl p-4 bg-[#101612] border transition-all duration-200 cursor-pointer flex flex-col justify-between min-h-[166px] ${
                      isSelected
                        ? 'border-emerald-500/45 shadow-[0_0_24px_rgba(34,197,94,0.12)]'
                        : 'border-white/[0.08] hover:border-emerald-500/30'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3.5">
                        <span className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                          {renderCourseIcon(course.iconType)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-semibold text-emerald-400 whitespace-nowrap">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>Verified Course</span>
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors leading-snug">
                        {course.title}
                      </h3>
                    </div>

                    <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                      {course.desktopDesc}
                    </p>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setHighlightedIdx((prev) => (prev + 1) % FEATURED_COURSES.length)}
              aria-label="Next featured course"
              className="w-9 h-9 rounded-full bg-white/[0.04] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Desktop Carousel Dots */}
          <div className="mt-6 flex items-center justify-center gap-2">
            {FEATURED_COURSES.map((course, idx) => (
              <button
                key={course.id}
                type="button"
                aria-label={`Focus ${course.title}`}
                onClick={() => setHighlightedIdx(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === highlightedIdx ? 'w-6 bg-[#22c55e]' : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Mobile Horizontal Side-Scrollable Course Cards */}
        <div className="md:hidden mt-6">
          <div className="flex items-center justify-end gap-0.5 text-[11px] text-slate-400 mb-2">
            <span>Swipe courses</span>
            <ChevronRight className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-3 pb-2 -mx-4 px-4 no-scrollbar">
            {FEATURED_COURSES.map((course, idx) => {
              const isSelected = idx === highlightedIdx;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => handleCardSelect(course, idx)}
                  className={`w-[236px] shrink-0 snap-start text-left rounded-2xl p-4 bg-[#101612] border flex flex-col justify-between min-h-[154px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-500/45 shadow-[0_0_20px_rgba(34,197,94,0.12)]'
                      : 'border-white/[0.08] hover:border-emerald-500/35'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <span className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        {renderCourseIcon(course.iconType)}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[9.5px] font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>Verified Course</span>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-white leading-snug">
                      {course.title}
                    </h3>
                  </div>

                  <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                    {course.mobileDesc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom 2 Feature Highlight Cards */}
        <div className="mt-8 sm:mt-12 grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl mx-auto">
          <div className="rounded-2xl p-5 bg-[#101612] border border-white/[0.08] flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">20+ Industry Courses</h3>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-400 leading-snug">
                Practical, high-income skill training designed for modern earners
              </p>
            </div>
          </div>

          <div className="rounded-2xl p-5 bg-[#101612] border border-white/[0.08] flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">Verified Certificates</h3>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-400 leading-snug">
                Receive ISO-certified completion credentials tracked by real-time watch-hours
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
