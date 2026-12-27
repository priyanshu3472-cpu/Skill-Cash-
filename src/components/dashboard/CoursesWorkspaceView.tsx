import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  FolderGit2,
  GraduationCap,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Video,
  XCircle,
} from 'lucide-react';
import type { HubResourceItem } from '../../services/educashRealtime';
import { getTierById, type DashboardCourse, type TierId, type UserAccount } from '../../utils/affiliateEngine';
import { isSafeExternalHttpUrl } from '../../utils/authValidation';
import { downloadBlobSafely, downloadResourcePdf } from '../../utils/downloadUtils';
import {
  computeCertificateStats,
  countChecklistStats,
  formatWatchHoursSummary,
  getCourseWorkspace,
  getQuizQuestionSet,
  gradeMilestoneQuiz,
  isModuleUnlocked,
  resolveModuleVideoSource,
  type CourseProgressState,
  type GradedQuizQuestionResult,
  type WorkspaceResource,
} from '../../utils/learningWorkspace';
import { CertificateCard } from './CertificateCard';
import { CourseVideoPlayer } from './CourseVideoPlayer';

type WorkspaceTab = 'lessons' | 'quiz' | 'resources' | 'certificate';

interface CoursesWorkspaceViewProps {
  user: UserAccount;
  activeTierId: TierId;
  courses: DashboardCourse[];
  selectedCourseId: string;
  searchQuery: string;
  courseSwitcherOpen: boolean;
  onToggleCourseSwitcher: (open: boolean) => void;
  onClearSearch: () => void;
  onSelectCourse: (courseId: string) => void;
  progressState: CourseProgressState;
  onSelectModule: (moduleId: string) => void;
  onSelectChapter: (chapterId: string) => void;
  onToggleChecklistItem: (moduleId: string, item: string) => void;
  onToggleBookmark: (moduleId: string) => void;
  onUpdateNote: (moduleId: string, noteText: string) => void;
  onHeartbeat: (
    moduleId: string,
    currentAbsPositionSeconds: number,
    playbackRate: number,
  ) => { seekBlocked: boolean; completedNow: boolean };
  onCompleteLessonBoost: () => void;
  onPassQuiz: (moduleId?: string) => void;
  onIssueCredential: (credentialId: string) => void;
  onOpenVerifyRoute: (credentialId: string) => void;
  onUnlockCertificateDemo: () => void;
  hubResources?: HubResourceItem[];
}

export const CoursesWorkspaceView: React.FC<CoursesWorkspaceViewProps> = ({
  user,
  activeTierId,
  courses,
  selectedCourseId,
  searchQuery,
  courseSwitcherOpen,
  onToggleCourseSwitcher,
  onClearSearch,
  onSelectCourse,
  progressState,
  onSelectModule,
  onSelectChapter,
  onToggleChecklistItem,
  onToggleBookmark,
  onUpdateNote,
  onHeartbeat,
  onCompleteLessonBoost,
  onPassQuiz,
  onIssueCredential,
  onOpenVerifyRoute,
  onUnlockCertificateDemo,
  hubResources = [],
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lessons');
  const [quizRefreshAttempt, setQuizRefreshAttempt] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{
    correctCount: number;
    total: number;
    scorePercent: number;
    passed: boolean;
    questionResults: GradedQuizQuestionResult[];
  } | null>(null);
  const [copiedResourceId, setCopiedResourceId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [resourceToast, setResourceToast] = useState<string | null>(null);

  const workspace = getCourseWorkspace(selectedCourseId);
  const activeTier = getTierById(activeTierId);

  const activeModule =
    workspace.modules.find((m) => m.id === progressState.activeModuleId) ??
    workspace.modules.find((m) => m.durationLabel.includes('Now Playing')) ??
    workspace.modules[0];

  const activeChapter =
    activeModule.chapters?.find((c) => c.id === progressState.activeChapterId) ??
    activeModule.chapters?.[0];

  useEffect(() => {
    setQuizRefreshAttempt(0);
    setQuizAnswers({});
    setQuizResult(null);
  }, [selectedCourseId, activeModule.id]);

  const resolvedVideoSource = useMemo(
    () =>
      resolveModuleVideoSource({
        courseId: workspace.courseId,
        moduleId: activeModule.id,
        chapterId: activeChapter?.id,
        hubResources,
      }),
    [workspace.courseId, activeModule.id, activeChapter?.id, hubResources],
  );

  const activeQuizQuestions = useMemo(
    () => getQuizQuestionSet(workspace, quizRefreshAttempt, activeModule.id),
    [workspace, quizRefreshAttempt, activeModule.id],
  );

  const activeWatchRecord = progressState.moduleWatchMap[activeModule.id];
  const dynamicCourseResources: WorkspaceResource[] = useMemo(
    () =>
      hubResources
        .filter(
          (r) =>
            r.published &&
            r.category === 'course_resource' &&
            !r.slotKey.startsWith('module_video__') &&
            !r.slotKey.startsWith('chapter_video__') &&
            !r.slotKey.startsWith('course_video__') &&
            (!r.courseId || r.courseId === workspace.courseId) &&
            (!r.moduleId || r.moduleId === activeModule.id),
        )
        .map((r) => {
          const safeUrl = r.url && isSafeExternalHttpUrl(r.url) ? r.url : undefined;
          const mappedKind: WorkspaceResource['kind'] =
            r.kind === 'video' ? 'video' : r.kind === 'link' ? 'repo' : 'pdf';
          return {
            id: r.id,
            title: r.title,
            filename: r.filename || `${r.slotKey}.pdf`,
            kind: mappedKind,
            sizeLabel:
              r.kind === 'video'
                ? 'Module Video Resource'
                : r.kind === 'link'
                  ? 'External Link'
                  : safeUrl
                    ? 'PDF & Template Link'
                    : 'Published PDF',
            repoUrl: safeUrl,
            sections: r.sections ?? [],
          };
        }),
    [hubResources, workspace.courseId, activeModule.id],
  );

  const moduleResources = useMemo(
    () => [
      ...dynamicCourseResources,
      ...(activeModule.resources?.length ? activeModule.resources : workspace.resources),
    ],
    [dynamicCourseResources, activeModule.resources, workspace.resources],
  );

  const checklistStats = useMemo(
    () => countChecklistStats(workspace, progressState.checkedChecklistItems),
    [workspace, progressState.checkedChecklistItems],
  );

  const certStats = computeCertificateStats({
    watchedMinutes: progressState.watchedMinutes,
    totalHours: workspace.totalHours,
    quizzesPassed: progressState.quizzesPassed,
    totalQuizzes: workspace.totalQuizzes,
    checklistsCompleted: checklistStats.completedChecklists,
    totalChecklists: checklistStats.totalChecklists,
  });

  const activeModuleChecklist = activeModule.quickChecklist ?? [];
  const checkedItemsForActiveModule = progressState.checkedChecklistItems?.[activeModule.id] ?? [];

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    if (!normalizedSearch) return workspace.modules;
    return workspace.modules.filter(
      (m) =>
        m.title.toLowerCase().includes(normalizedSearch) ||
        m.lessonTitle.toLowerCase().includes(normalizedSearch) ||
        m.description.toLowerCase().includes(normalizedSearch),
    );
  }, [workspace.modules, normalizedSearch]);

  const filteredResources = useMemo(() => {
    if (!normalizedSearch) return moduleResources;
    return moduleResources.filter(
      (r) =>
        r.title.toLowerCase().includes(normalizedSearch) ||
        r.filename.toLowerCase().includes(normalizedSearch),
    );
  }, [moduleResources, normalizedSearch]);

  const handleNextModule = () => {
    const currentIdx = workspace.modules.findIndex((m) => m.id === activeModule.id);
    const nextMod = workspace.modules[currentIdx + 1];
    if (!nextMod) return;
    const access = isModuleUnlocked(nextMod, activeTierId);
    if (access.unlocked) {
      setLockedNotice(null);
      onSelectModule(nextMod.id);
    } else {
      setLockedNotice(
        `${nextMod.title} requires ${getTierById(nextMod.requiredTierId).name} or completing earlier modules.`,
      );
    }
  };

  const handleSubmitQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    const res = gradeMilestoneQuiz(activeQuizQuestions, quizAnswers);
    setQuizResult(res);
    if (res.passed) {
      onPassQuiz(activeModule.id);
    }
  };

  const handleRetryQuiz = () => {
    setQuizAnswers({});
    setQuizResult(null);
  };

  const handleRefreshQuizQuestions = () => {
    setQuizRefreshAttempt((prev) => prev + 1);
    setQuizAnswers({});
    setQuizResult(null);
  };

  const handleDownloadResource = async (resItem: WorkspaceResource) => {
    const hasContent = Boolean(resItem.sections?.length || resItem.repoUrl);
    if (!hasContent) {
      setResourceToast('Resource not uploaded yet. Check back soon.');
      window.setTimeout(() => setResourceToast(null), 3200);
      return;
    }
    if (resItem.sections.length === 0 && resItem.repoUrl) {
      setResourceToast(`Resource ready — click "Repo" to open ${resItem.repoUrl}`);
      window.setTimeout(() => setResourceToast(null), 3200);
      return;
    }
    setDownloadingId(resItem.id);
    try {
      if (resItem.kind === 'pdf' || resItem.kind === 'checklist') {
        await downloadResourcePdf({
          title: resItem.title,
          filename: resItem.filename,
          sections: resItem.sections,
        });
      } else {
        const content = resItem.sections.join('\n');
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        await downloadBlobSafely(blob, resItem.filename);
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyResource = async (resItem: WorkspaceResource) => {
    try {
      const text = resItem.repoUrl ?? resItem.sections.join('\n');
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopiedResourceId(resItem.id);
    window.setTimeout(() => setCopiedResourceId(null), 1600);
  };

  const renderTabPanel = () => {
    if (activeTab === 'quiz') {
      return (
        <section
          aria-label="Milestone Quiz"
          className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                Milestone Quiz — {activeModule.breadcrumbLabel}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                80% passing score required to unlock certificate credit ({progressState.quizzesPassed}/
                {workspace.totalQuizzes} passed)
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#D4AF37]/12 border border-[#D4AF37]/35 text-[11px] font-semibold text-[#8A6508] dark:text-[#E5C76B]">
              80% Passing Score
            </span>
          </div>

          <form onSubmit={handleSubmitQuiz} className="space-y-4">
            {activeQuizQuestions.map((q, qIdx) => {
              const qResult = quizResult?.questionResults.find((r) => r.questionId === q.id);
              return (
                <fieldset
                  key={`${q.id}-${quizRefreshAttempt}`}
                  className={`rounded-xl bg-slate-50 dark:bg-[#0D1014] border p-3.5 space-y-2.5 ${
                    qResult
                      ? qResult.isCorrect
                        ? 'border-emerald-500/45'
                        : 'border-rose-500/45'
                      : 'border-slate-200 dark:border-[#1E232B]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 px-1">
                    <legend className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white flex-1">
                      {qIdx + 1}. {q.question}
                    </legend>
                    {qResult && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                          qResult.isCorrect
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/35'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/35'
                        }`}
                      >
                        {qResult.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Correct</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" />
                            <span>Incorrect</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {q.options.map((opt, optIdx) => {
                      const checked = quizAnswers[q.id] === optIdx;
                      const isCorrectOption = Boolean(qResult) && optIdx === q.correctIndex;
                      const isSelectedWrong = Boolean(qResult) && !qResult?.isCorrect && checked;

                      return (
                        <label
                          key={`${q.id}-${optIdx}`}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            isCorrectOption
                              ? 'bg-emerald-500/12 border-emerald-500/60 text-emerald-800 dark:text-emerald-200 font-semibold'
                              : isSelectedWrong
                                ? 'bg-rose-500/12 border-rose-500/60 text-rose-700 dark:text-rose-300 font-medium'
                                : checked
                                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-slate-900 dark:text-[#F3DC8B] font-medium'
                                  : 'bg-white dark:bg-[#111419] border-slate-200 dark:border-[#1E232B] text-slate-700 dark:text-slate-300 hover:border-[#D4AF37]/40'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`${q.id}-${quizRefreshAttempt}`}
                            checked={checked}
                            onChange={() => {
                              setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                              if (quizResult) setQuizResult(null);
                            }}
                            className="accent-[#D4AF37]"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>

                  {qResult && !qResult.isCorrect && (
                    <div className="mt-2 rounded-lg bg-rose-500/8 dark:bg-rose-950/30 border border-rose-500/30 px-3 py-2.5 text-xs space-y-1">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        Correct Answer: {qResult.correctAnswerText}
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        <span className="font-semibold">Explanation:</span> {qResult.explanation}
                      </p>
                    </div>
                  )}
                </fieldset>
              );
            })}

            {quizResult && (
              <div
                className={`rounded-xl px-4 py-3 border text-xs sm:text-sm flex items-center justify-between gap-3 ${
                  quizResult.passed
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/10 border-[#D4AF37]/45 text-amber-800 dark:text-[#F3DC8B]'
                }`}
              >
                <span>
                  Score: <strong className="tabular-nums">{quizResult.scorePercent}%</strong> (
                  {quizResult.correctCount}/{quizResult.total} correct) —{' '}
                  {quizResult.passed
                    ? 'Passed! Milestone Quiz credit added to Certificate Status.'
                    : 'Minimum 80% required to pass. Review the explanations above and retry or try new questions.'}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {quizResult && (
                <button
                  type="button"
                  onClick={handleRetryQuiz}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#2A3347] text-slate-700 dark:text-slate-200 hover:border-[#D4AF37] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefreshQuizQuestions}
                className="px-3.5 py-2 rounded-lg border border-[#D4AF37]/45 text-[#8A6508] dark:text-[#F3DC8B] hover:bg-[#D4AF37]/10 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh / Try New Questions</span>
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                Submit Milestone Quiz
              </button>
            </div>
          </form>
        </section>
      );
    }

    if (activeTab === 'resources') {
      return (
        <section
          aria-label="Resources and Code"
          className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              Resources &amp; Starter Code ({filteredResources.length})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Module {activeModule.number} Downloads
            </span>
          </div>

          {resourceToast && (
            <div
              role="status"
              className="rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/45 px-3.5 py-2.5 text-xs font-semibold text-[#8A6508] dark:text-[#F3DC8B]"
            >
              {resourceToast}
            </div>
          )}

          {filteredResources.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No resources matched &ldquo;{searchQuery}&rdquo;.{' '}
              <button
                type="button"
                onClick={onClearSearch}
                className="text-[#9A740D] dark:text-[#D4AF37] underline cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredResources.map((item) => {
                const safeHref = item.repoUrl && isSafeExternalHttpUrl(item.repoUrl) ? item.repoUrl : null;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-[#15181F] border border-[#D4AF37]/30 flex items-center justify-center shrink-0 text-[#9A740D] dark:text-[#D4AF37]">
                        {item.kind === 'video' ? (
                          <Video className="w-4 h-4" />
                        ) : item.kind === 'repo' ? (
                          <FolderGit2 className="w-4 h-4" />
                        ) : item.kind === 'code' ? (
                          <FileCode2 className="w-4 h-4" />
                        ) : (
                          <FileText className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {safeHref ? safeHref : `${item.filename} • ${item.sizeLabel}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyResource(item)}
                        aria-label={`Copy ${item.filename}`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B36] text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-[#D4AF37]/50 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedResourceId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {copiedResourceId === item.id ? 'Copied' : 'Copy'}
                        </span>
                      </button>

                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[11px] font-semibold text-[#8A6508] dark:text-[#E5C76B] hover:bg-[#D4AF37]/10 inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {item.kind === 'video' ? 'Watch' : 'Open'}
                          </span>
                        </a>
                      )}

                      {(!safeHref || item.sections.length > 0) && (
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => handleDownloadResource(item)}
                          aria-label={`Download ${item.filename}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{downloadingId === item.id ? 'Saving...' : 'Download'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      );
    }

    if (activeTab === 'certificate') {
      return (
        <section
          aria-label="Certificate Progress Details"
          className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                Verified Certificate Requirements
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete &ge;90% verified watch-hours and milestone quizzes to unlock your QR-verified PDF certificate.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#9A740D] dark:text-[#E5C76B] tabular-nums">
              {certStats.percentWatched}% Complete
            </span>
          </div>

          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] p-3 flex items-center justify-between">
              <span className="text-slate-700 dark:text-slate-200">
                1. Verified Watch Time ({formatWatchHoursSummary(progressState.watchedMinutes, workspace.totalHours)})
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  certStats.isWatchComplete ? 'text-emerald-500' : 'text-[#D4AF37]'
                }`}
              >
                {certStats.isWatchComplete ? '✓ Completed' : `${certStats.percentWatched}%`}
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] p-3 flex items-center justify-between">
              <span className="text-slate-700 dark:text-slate-200">
                2. Self-Check &amp; Milestone Quizzes Passed (80%+ Score)
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  certStats.isQuizComplete ? 'text-emerald-500' : 'text-[#D4AF37]'
                }`}
              >
                {progressState.quizzesPassed}/{workspace.totalQuizzes} Passed
              </span>
            </div>

            {certStats.totalChecklists > 0 && (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] p-3 flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-200">
                  3. Module Quick Reference Checklists
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    certStats.isChecklistComplete ? 'text-emerald-500' : 'text-[#D4AF37]'
                  }`}
                >
                  {certStats.checklistsCompleted}/{certStats.totalChecklists} Completed
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCompleteLessonBoost}
              className="px-3.5 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Record Lesson Watch Time (+2h)</span>
            </button>
            {!certStats.isUnlocked && (
              <button
                type="button"
                onClick={onUnlockCertificateDemo}
                className="px-3.5 py-2 rounded-lg border border-[#D4AF37]/45 text-xs font-semibold text-[#8A6508] dark:text-[#E5C76B] hover:bg-[#D4AF37]/10 flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Simulate 100% Certificate Unlock</span>
              </button>
            )}
          </div>
        </section>
      );
    }

    return null;
  };

  const savedNote = progressState.personalNotes[activeModule.id] ?? '';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Desktop Breadcrumb & Course Header */}
      <div className="hidden lg:block space-y-2.5 relative">
        <div className="flex items-center gap-2 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={() => onToggleCourseSwitcher(!courseSwitcherOpen)}
            aria-expanded={courseSwitcherOpen}
            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-[#9A740D] dark:hover:text-[#D4AF37] font-medium transition-colors cursor-pointer"
          >
            <span>Courses</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-800 dark:text-slate-200 font-medium">
            {workspace.shortTitle}
          </span>
          <span aria-hidden="true">/</span>
          <span>{activeModule.breadcrumbLabel}</span>
        </div>

        <div>
          <h1 className="text-[25px] xl:text-[27px] font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
            {workspace.headerTitle}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#9A740D] dark:text-[#D4AF37]">
            <span className="inline-flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>Certificate Instructor: {workspace.instructorName}</span>
            </span>
            <span className="text-slate-400">&bull;</span>
            <span className="text-slate-600 dark:text-slate-300">
              Drive Folder: {workspace.driveFolderLabel}
            </span>
            <span className="text-slate-400">&bull;</span>
            <span>Tier: {activeTier.shortName}</span>
          </p>
        </div>
      </div>

      {/* Course Switcher Dropdown */}
      {courseSwitcherOpen && (
        <div
          role="region"
          aria-label="Switch Active Course"
          className="rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/40 p-3.5 shadow-xl"
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Select from All 5 High-Income Courses
            </span>
            <button
              type="button"
              onClick={() => onToggleCourseSwitcher(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {courses.map((c) => {
              const isSelected = c.id === workspace.courseId;
              const spec = getCourseWorkspace(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCourse(c.id);
                    onToggleCourseSwitcher(false);
                  }}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#8A6508] dark:text-[#F3DC8B]'
                      : 'bg-slate-50 dark:bg-[#0D1014] border-slate-200 dark:border-[#1E232B] text-slate-700 dark:text-slate-300 hover:border-[#D4AF37]/40'
                  }`}
                >
                  <p className="text-xs font-semibold truncate">{c.title}</p>
                  <p className="text-[10px] opacity-75 mt-0.5 truncate">
                    {spec.instructorName} &bull; {spec.totalHours}h
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.62fr)_minmax(340px,1fr)] gap-5 lg:gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-4 min-w-0">
          <CourseVideoPlayer
            youtubeSource={resolvedVideoSource}
            playlistLabel={workspace.playlistLabel}
            activeChapterLabel={
              activeChapter
                ? `${activeChapter.code} ${activeChapter.title} (${activeChapter.durationLabel}) — ${activeModule.breadcrumbLabel}`
                : activeModule.lessonTitle
            }
            instructorName={
              activeChapter?.instructorName ||
              activeModule.instructorName ||
              workspace.instructorName
            }
            module={activeModule}
            watchRecord={activeWatchRecord}
            courseProgressPercent={progressState.courseProgressPercent}
            watchedMinutes={progressState.watchedMinutes}
            totalHours={workspace.totalHours}
            isBookmarked={progressState.bookmarkedLessons.includes(activeModule.id)}
            onToggleBookmark={() => onToggleBookmark(activeModule.id)}
            onNextModule={handleNextModule}
            onHeartbeat={(absPos, rate) => onHeartbeat(activeModule.id, absPos, rate)}
            onCompleteLessonBoost={onCompleteLessonBoost}
          />

          {/* Clickable Module Chapters Strip (when chapters exist, e.g. 1.1..5.3) */}
          {activeModule.chapters && activeModule.chapters.length > 0 && (
            <section
              aria-label="Module Chapters"
              className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    {activeModule.breadcrumbLabel} Chapters ({activeModule.chapters.length})
                  </span>
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {workspace.playlistLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeModule.chapters.map((ch) => {
                  const isChSelected = activeChapter?.id === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectChapter(ch.id)}
                      className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        isChSelected
                          ? 'bg-[#D4AF37]/12 border-[#D4AF37]/60 text-slate-900 dark:text-[#F3DC8B]'
                          : 'bg-slate-50 dark:bg-[#0D1014] border-slate-200 dark:border-[#1E232B] text-slate-700 dark:text-slate-300 hover:border-[#D4AF37]/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold text-[#9A740D] dark:text-[#D4AF37]">
                          {ch.code}
                        </span>
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          {ch.durationLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium leading-snug line-clamp-2">
                        {ch.title}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeChapter && (
                <div className="rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] px-3 py-2.5 text-xs space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {activeChapter.code} {activeChapter.title} ({activeChapter.durationLabel})
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    <span className="font-medium text-slate-800 dark:text-slate-200">Goal:</span>{' '}
                    {activeChapter.learningGoal}
                  </p>
                  <p className="text-[11px] text-[#9A740D] dark:text-[#E5C76B]">
                    Practice: {activeChapter.practiceExercise}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* 4 Workspace Tabs Directly Under Video */}
          <div
            role="tablist"
            aria-label="Course learning workspace tabs"
            className="flex items-center justify-between sm:justify-start gap-2 sm:gap-6 border-b border-slate-200 dark:border-[#1E232B] overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lessons'}
              onClick={() => setActiveTab('lessons')}
              className={`pb-2.5 pt-1 inline-flex items-center gap-1 sm:gap-1.5 text-[10.5px] sm:text-[13px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'lessons'
                  ? 'border-[#D4AF37] text-[#9A740D] dark:text-[#F3DC8B]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Lessons &amp; Notes</span>
              <span className="sm:hidden">Lessons</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'quiz'}
              onClick={() => setActiveTab('quiz')}
              className={`pb-2.5 pt-1 inline-flex items-center gap-1 sm:gap-1.5 text-[10.5px] sm:text-[13px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'quiz'
                  ? 'border-[#D4AF37] text-[#9A740D] dark:text-[#F3DC8B]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Milestone Quiz</span>
              <span className="sm:hidden">Quiz (Ready)</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'resources'}
              onClick={() => setActiveTab('resources')}
              className={`pb-2.5 pt-1 inline-flex items-center gap-1 sm:gap-1.5 text-[10.5px] sm:text-[13px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'resources'
                  ? 'border-[#D4AF37] text-[#9A740D] dark:text-[#F3DC8B]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FolderGit2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Resources &amp; Code ({moduleResources.length})</span>
              <span className="sm:hidden">Resources ({moduleResources.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'certificate'}
              onClick={() => setActiveTab('certificate')}
              className={`pb-2.5 pt-1 inline-flex items-center gap-1 sm:gap-1.5 text-[10.5px] sm:text-[13px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'certificate'
                  ? 'border-[#D4AF37] text-[#9A740D] dark:text-[#F3DC8B]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Certificate Progress</span>
              <span className="sm:hidden">Cert ({certStats.percentWatched}%)</span>
            </button>
          </div>

          {activeTab !== 'lessons' && renderTabPanel()}

          {/* Desktop Video Description & Assessment Progress */}
          {activeTab === 'lessons' && (
            <div className="hidden lg:block space-y-5 pt-1">
              <section aria-label="Video Description and Notes" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    Video Description &amp; Notes
                  </h2>
                  <button
                    type="button"
                    onClick={() => setNoteEditorOpen((o) => !o)}
                    className="text-xs font-medium text-[#9A740D] dark:text-[#D4AF37] hover:underline cursor-pointer"
                  >
                    {noteEditorOpen ? 'Hide Personal Note' : 'Personal Notes'}
                  </button>
                </div>

                <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {activeModule.description}
                </p>

                {noteEditorOpen && (
                  <div className="pt-2">
                    <textarea
                      rows={3}
                      value={savedNote}
                      onChange={(e) => onUpdateNote(activeModule.id, e.target.value)}
                      placeholder="Write timestamped notes for this lesson..."
                      aria-label="Personal lesson notes"
                      className="w-full rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] focus:border-[#D4AF37]/60 focus:outline-none p-3 text-xs text-slate-800 dark:text-slate-200"
                    />
                  </div>
                )}
              </section>

              <section aria-label="Assessment Progress" className="space-y-1.5">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                  Assessment Progress
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('quiz')}
                  className="text-left text-[13px] text-slate-600 dark:text-slate-400 hover:text-[#9A740D] dark:hover:text-[#F3DC8B] transition-colors cursor-pointer"
                >
                  {activeModule.assessmentNote}
                </button>
              </section>

              {/* Dedicated Inline Module Resources Section */}
              <section
                aria-label="Module Resources"
                className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                    Resources — Module {activeModule.number}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('resources')}
                    className="text-xs font-medium text-[#9A740D] dark:text-[#D4AF37] hover:underline cursor-pointer"
                  >
                    View all ({moduleResources.length})
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {moduleResources.slice(0, 4).map((resItem) => {
                    const safeHref =
                      resItem.repoUrl && isSafeExternalHttpUrl(resItem.repoUrl)
                        ? resItem.repoUrl
                        : null;
                    return (
                      <div
                        key={`inline-${resItem.id}`}
                        className="rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {resItem.kind === 'video' ? (
                            <Video className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          )}
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                            {resItem.title}
                          </span>
                        </div>
                        {safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-[#9A740D] dark:text-[#F3DC8B] hover:underline shrink-0"
                          >
                            Open
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleDownloadResource(resItem)}
                            className="text-[11px] font-semibold text-[#9A740D] dark:text-[#F3DC8B] hover:underline shrink-0 cursor-pointer"
                          >
                            PDF
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN — Certificate + Clickable Modules + Side-by-Side Study Materials & Checklist */}
        <div className="space-y-5 min-w-0">
          <CertificateCard
            workspace={workspace}
            learnerName={user.fullName}
            tierName={activeTier.name}
            watchedMinutes={progressState.watchedMinutes}
            quizzesPassed={progressState.quizzesPassed}
            checkedChecklistItems={progressState.checkedChecklistItems}
            issuedCredentialId={progressState.issuedCredentialId}
            onIssueCredential={onIssueCredential}
            onOpenVerifyRoute={onOpenVerifyRoute}
            onUnlockForDemo={onUnlockCertificateDemo}
          />

          {lockedNotice && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#8A6508] dark:text-[#F3DC8B] flex items-center justify-between gap-2">
              <span>{lockedNotice}</span>
              <button
                type="button"
                onClick={() => setLockedNotice(null)}
                className="text-[11px] font-semibold underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Modules & Syllabus Section */}
          <section aria-label="Modules and Syllabus">
            {/* Desktop Unified Dark Panel */}
            <div className="hidden lg:block rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E232B]">
                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-tight">
                  Modules &amp; Syllabus
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {workspace.totalLessons} Lessons &bull; {workspace.totalHours} Hours
                </p>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-[#1E232B]">
                {filteredModules.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No syllabus modules matched &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  filteredModules.map((mod) => {
                    const access = isModuleUnlocked(mod, activeTierId);
                    const modWatch = progressState.moduleWatchMap[mod.id];
                    const isCompleted =
                      access.unlocked &&
                      (mod.lessonsCompleted >= mod.totalLessons || Boolean(modWatch?.completed));
                    const isCurrent = access.unlocked && mod.id === activeModule.id;

                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => {
                          if (access.unlocked) {
                            setLockedNotice(null);
                            onSelectModule(mod.id);
                          } else {
                            setLockedNotice(
                              `${mod.title} is ${access.reason}. Upgrade tier or complete prerequisites to unlock.`,
                            );
                          }
                        }}
                        className={`w-full px-5 py-3.5 text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[#D4AF37]/8'
                            : access.unlocked
                              ? 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                              : 'opacity-80 hover:bg-slate-50/50 dark:hover:bg-white/[0.015]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-[13px] font-medium leading-snug ${
                              access.unlocked
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {mod.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-500">
                            {access.unlocked
                              ? mod.chapters?.length && !mod.durationLabel.includes('Chapter')
                                ? `${mod.chapters.length} Chapters • ${mod.durationLabel}`
                                : mod.durationLabel
                              : access.reason}
                          </p>
                        </div>

                        <div className="shrink-0 text-right pt-0.5">
                          {!access.unlocked ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                              <Lock className="w-3 h-3" />
                            </span>
                          ) : isCurrent ? (
                            <div className="text-[11px] font-medium text-[#B8860B] dark:text-[#D4AF37] leading-tight">
                              <span className="block">
                                Current Lesson {Math.max(1, mod.lessonsCompleted + 1)}
                              </span>
                              <span className="block text-[10px] text-slate-400 tabular-nums">
                                ({Math.floor(mod.lessonDurationSeconds / 60)}m)
                              </span>
                            </div>
                          ) : isCompleted ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-[#34B383]">
                              <Check className="w-3 h-3" />
                              <span>Completed</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Open</span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Mobile Individual Module Cards */}
            <div className="lg:hidden space-y-2.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                Course Syllabus ({workspace.totalLessons} Lessons &bull; {workspace.totalHours} Hours)
              </h2>

              {filteredModules.map((mod) => {
                const access = isModuleUnlocked(mod, activeTierId);
                const modWatch = progressState.moduleWatchMap[mod.id];
                const isCompleted =
                  access.unlocked &&
                  (mod.lessonsCompleted >= mod.totalLessons || Boolean(modWatch?.completed));
                const isCurrent = access.unlocked && mod.id === activeModule.id;

                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      if (access.unlocked) {
                        setLockedNotice(null);
                        onSelectModule(mod.id);
                      } else {
                        setLockedNotice(
                          `${mod.title} is ${access.reason}. Upgrade tier or complete prerequisites to unlock.`,
                        );
                      }
                    }}
                    className={`w-full rounded-xl bg-white dark:bg-[#111419] border px-3.5 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border-[#D4AF37]/45'
                        : 'border-slate-200 dark:border-[#1E232B]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                          access.unlocked ? 'bg-[#D4AF37]' : 'bg-slate-400 dark:bg-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-[13px] font-medium leading-snug ${
                            access.unlocked
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {mod.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {isCurrent ? (
                            <>
                              {mod.lessonsCompleted}/{mod.totalLessons} Lessons &mdash;{' '}
                              <span className="text-[#9A740D] dark:text-[#D4AF37] font-medium">
                                Now Playing: Lesson {Math.max(1, mod.lessonsCompleted + 1)} (
                                {Math.floor(mod.lessonDurationSeconds / 60)}m)
                              </span>
                            </>
                          ) : access.unlocked ? (
                            mod.durationLabel
                          ) : (
                            access.reason
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-[#34B383]">
                          <Check className="w-3 h-3" />
                          <span>Completed</span>
                        </span>
                      ) : !access.unlocked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      ) : null}
                    </div>
                  </button>
                );
              })}

              {activeTab === 'lessons' && (
                <div className="pt-2 space-y-3">
                  <div className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Video Description &amp; Notes
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {activeModule.description}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Assessment Progress
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('quiz')}
                      className="text-left text-xs text-[#9A740D] dark:text-[#D4AF37] font-medium cursor-pointer"
                    >
                      {activeModule.assessmentNote}
                    </button>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Resources — Module {activeModule.number}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('resources')}
                        className="text-xs font-medium text-[#9A740D] dark:text-[#D4AF37] hover:underline cursor-pointer"
                      >
                        All ({moduleResources.length})
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {moduleResources.slice(0, 3).map((resItem) => {
                        const safeHref =
                          resItem.repoUrl && isSafeExternalHttpUrl(resItem.repoUrl)
                            ? resItem.repoUrl
                            : null;
                        return (
                          <div
                            key={`mob-inline-${resItem.id}`}
                            className="rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-800 dark:text-slate-200 truncate">
                              {resItem.title}
                            </span>
                            {safeHref ? (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-[#9A740D] dark:text-[#F3DC8B] shrink-0"
                              >
                                Open
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleDownloadResource(resItem)}
                                className="font-semibold text-[#9A740D] dark:text-[#F3DC8B] shrink-0 cursor-pointer"
                              >
                                PDF
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Side-by-Side Attached Study Materials, PDF Guides & Quick Reference Checklist */}
          <section
            aria-label="Side-by-Side Study Materials and Checklist"
            className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-4 sm:p-5 space-y-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-tight">
                  Study Materials &amp; Notes
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeModule.breadcrumbLabel} &bull; Drive: {activeModule.driveFolderLabel ?? workspace.driveFolderLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('quiz')}
                className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/12 border border-[#D4AF37]/35 text-[11px] font-semibold text-[#8A6508] dark:text-[#F3DC8B] hover:bg-[#D4AF37]/20 shrink-0 cursor-pointer"
              >
                Self-Check Quiz
              </button>
            </div>

            {/* Attached Module PDFs & Links */}
            <div className="space-y-2">
              {moduleResources.map((resItem) => {
                const safeHref =
                  resItem.repoUrl && isSafeExternalHttpUrl(resItem.repoUrl)
                    ? resItem.repoUrl
                    : null;
                return (
                  <div
                    key={`side-${resItem.id}`}
                    className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] px-3 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {resItem.kind === 'video' ? (
                        <Video className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      ) : resItem.kind === 'repo' ? (
                        <FolderGit2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {resItem.title}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                          {resItem.sizeLabel}
                        </p>
                      </div>
                    </div>

                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg border border-[#D4AF37]/40 text-[11px] font-semibold text-[#8A6508] dark:text-[#F3DC8B] hover:bg-[#D4AF37]/10 shrink-0"
                      >
                        Open
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled={downloadingId === resItem.id}
                        onClick={() => void handleDownloadResource(resItem)}
                        className="px-2.5 py-1 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>{downloadingId === resItem.id ? '...' : 'PDF'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Interactive Quick Reference Checklist */}
            {activeModuleChecklist.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E232B] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Quick Reference Checklist
                  </h3>
                  <span className="text-[11px] font-semibold text-[#9A740D] dark:text-[#E5C76B] tabular-nums">
                    {checkedItemsForActiveModule.length}/{activeModuleChecklist.length} Done
                  </span>
                </div>

                <div className="space-y-1.5">
                  {activeModuleChecklist.map((item) => {
                    const isChecked = checkedItemsForActiveModule.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => onToggleChecklistItem(activeModule.id, item)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left flex items-start gap-2 text-xs transition-colors cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-500/8 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                            : 'bg-slate-50 dark:bg-[#0D1014] border-slate-200 dark:border-[#1E232B] text-slate-700 dark:text-slate-300 hover:border-[#D4AF37]/40'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <span className="leading-snug">{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
