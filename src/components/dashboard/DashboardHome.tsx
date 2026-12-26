import React from 'react';
import { Star } from 'lucide-react';
import { DASHBOARD_COURSES, type DashboardCourse } from '../../utils/affiliateEngine';
import { CourseLuxuryIcon, LearnEarnIllustration } from './DashboardIcons';

interface DashboardHomeProps {
  searchQuery: string;
  onClearSearch: () => void;
  onOpenCourse: (course: DashboardCourse) => void;
  onShowAllCourses: () => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  searchQuery,
  onClearSearch,
  onOpenCourse,
  onShowAllCourses,
}) => {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCourses = normalizedQuery
    ? DASHBOARD_COURSES.filter(
        (c) =>
          c.title.toLowerCase().includes(normalizedQuery) ||
          c.modules.some((m) => m.toLowerCase().includes(normalizedQuery)),
      )
    : DASHBOARD_COURSES;

  const enrolledCourse =
    DASHBOARD_COURSES.find((c) => c.id === 'digital-marketing') ?? DASHBOARD_COURSES[0];

  return (
    <div className="space-y-7 sm:space-y-8">
      {/* Section A — Learn & Earn Hero Banner */}
      <section
        aria-label="Learn and Earn Banner"
        className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/35 px-5 py-6 sm:px-8 sm:py-8 shadow-[0_14px_40px_rgba(0,0,0,0.28)] bg-[linear-gradient(125deg,#fdfbf7_0%,#f4efe3_55%,#e9f1f0_100%)] dark:bg-[linear-gradient(125deg,#1d1236_0%,#111b30_50%,#0c2c2d_100%)]"
      >
        {/* Subtle luxury geometric facet lines */}
        <svg
          viewBox="0 0 800 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-35 dark:opacity-25"
          aria-hidden="true"
        >
          <path d="M0 190 L220 40 L480 220" stroke="#D4AF37" strokeWidth="0.8" fill="none" />
          <path d="M520 0 L700 220 M610 0 L800 130 M440 220 L760 20" stroke="#D4AF37" strokeWidth="0.7" fill="none" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1
              className="text-[24px] sm:text-[38px] lg:text-[42px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Learn &amp; Earn
            </h1>
            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm lg:text-base font-medium text-[#7D5D12] dark:text-[#DFC78B]">
              Refer and earn up to 71% commission!
            </p>
          </div>

          <LearnEarnIllustration />
        </div>
      </section>

      {/* Section B — My Enrolled Courses */}
      <section aria-label="My Enrolled Courses">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            My Enrolled Courses
          </h2>
          <button
            type="button"
            onClick={onShowAllCourses}
            className="text-xs sm:text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            Show All
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/35 dark:border-[#D4AF37]/30 px-3.5 py-3.5 sm:px-5 sm:py-4 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-amber-50 dark:bg-[#15181E] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <CourseLuxuryIcon type={enrolledCourse.iconType} size="md" />
            </div>

            <div className="min-w-0 flex-1 max-w-md">
              <h3 className="text-[13px] sm:text-base font-semibold text-slate-900 dark:text-white leading-tight">
                {enrolledCourse.title}
              </h3>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {enrolledCourse.progressPercent}% Completed
              </p>
              <div
                className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E232B] overflow-hidden"
                role="progressbar"
                aria-valuenow={enrolledCourse.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Digital Marketing & Meta Ads completion progress"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#2B8A88]"
                  style={{ width: `${enrolledCourse.progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenCourse(enrolledCourse)}
            className="px-2.5 sm:px-5 py-1.5 sm:py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-[11px] sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Continue Learning
          </button>
        </div>
      </section>

      {/* Section C — All 5 High-Income Courses */}
      <section aria-label="All 5 High-Income Courses">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              All 5 High-Income Courses
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Master high-demand skills &amp; unlock affiliate earnings
            </p>
          </div>

          <button
            type="button"
            onClick={onShowAllCourses}
            className="lg:hidden text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-[#D4AF37] transition-colors shrink-0 mt-1 cursor-pointer"
          >
            Show All
          </button>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No courses matched &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-3 px-4 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-xs font-semibold cursor-pointer"
            >
              Show All 5 Courses
            </button>
          </div>
        ) : (
          <>
            {/* Desktop 5-Column Grid */}
            <div className="hidden lg:grid lg:grid-cols-5 gap-4">
              {filteredCourses.map((course) => (
                <article
                  key={course.id}
                  className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] hover:border-[#D4AF37]/45 p-4 flex flex-col justify-between transition-colors shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-amber-50/70 dark:bg-[#161A21] border border-slate-200 dark:border-[#2A303C] flex items-center justify-center shrink-0">
                        <CourseLuxuryIcon type={course.iconType} size="sm" />
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                        <span>{course.rating}</span>
                      </span>
                    </div>

                    <h3 className="mt-4 text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                      {course.title}
                    </h3>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {course.certificateLabel} &bull; {course.durationHours} Hours
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCourse(course)}
                    className="mt-5 w-full py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Start Learning
                  </button>
                </article>
              ))}
            </div>

            {/* Mobile Vertical Stacked Row Format */}
            <div className="lg:hidden space-y-2.5">
              {filteredCourses.map((course) => (
                <article
                  key={course.id}
                  className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] px-3 py-2.5 flex items-center justify-between gap-2 shadow-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-amber-50/70 dark:bg-[#161A21] border border-slate-200 dark:border-[#2A303C] flex items-center justify-center shrink-0">
                      <CourseLuxuryIcon type={course.iconType} size="sm" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                        {course.title}
                      </h3>
                      <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                        {course.certificateLabel} &bull; {course.durationHours} Hours
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      <Star className="w-3 h-3 fill-[#D4AF37] text-[#D4AF37]" />
                      <span>{course.rating}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCourse(course)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-[10.5px] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      View Course
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
