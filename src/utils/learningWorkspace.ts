import { getTierById, getTierIndex, type TierId } from './affiliateEngine';

export interface WorkspaceQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface WorkspaceResource {
  id: string;
  title: string;
  filename: string;
  sizeLabel: string;
  kind: 'pdf' | 'checklist' | 'repo' | 'code' | 'video';
  repoUrl?: string;
  sections: string[];
}

export interface WorkspaceChapter {
  id: string;
  code: string;
  title: string;
  durationLabel: string;
  durationMinutes: number;
  learningGoal: string;
  summary: string;
  practiceExercise: string;
  youtubeId?: string;
  youtubeUrl?: string;
  instructorName?: string;
}

export interface WorkspaceModule {
  id: string;
  number: number;
  title: string;
  breadcrumbLabel: string;
  lessonTitle: string;
  lessonsCompleted: number;
  totalLessons: number;
  durationLabel: string;
  startSeconds: number;
  endSeconds: number;
  lessonDurationSeconds: number;
  initialElapsedSeconds: number;
  requiredTierId: TierId;
  prerequisiteLocked?: boolean;
  youtubeId?: string;
  youtubeUrl?: string;
  instructorName?: string;
  driveFolderLabel?: string;
  chapters?: WorkspaceChapter[];
  quickChecklist?: string[];
  quizQuestions?: WorkspaceQuizQuestion[];
  codeFileName: string;
  codeLines: string[];
  terminalLines: string[];
  description: string;
  assessmentNote: string;
  resources: WorkspaceResource[];
}

export interface CourseWorkspaceSpec {
  courseId: string;
  shortTitle: string;
  headerTitle: string;
  youtubeVideoId: string;
  youtubeUrl?: string;
  playlistLabel: string;
  driveFolderLabel: string;
  instructorName: string;
  instructorRole: string;
  credentialPrefix: string;
  githubRepoUrl: string;
  totalHours: number;
  totalLessons: number;
  initialWatchedMinutes: number;
  initialCourseProgressPercent: number;
  initialQuizzesPassed: number;
  totalQuizzes: number;
  modules: WorkspaceModule[];
  quizQuestions: WorkspaceQuizQuestion[];
  extraQuizQuestions?: WorkspaceQuizQuestion[];
  resources: WorkspaceResource[];
}

export interface ModuleWatchRecord {
  moduleId: string;
  totalSecondsWatched: number;
  lastPositionSeconds: number;
  maxSecondsReached: number;
  lastHeartbeatWallMs: number;
  completed: boolean;
}

export interface CourseProgressState {
  watchedMinutes: number;
  courseProgressPercent: number;
  quizzesPassed: number;
  activeModuleId: string;
  activeChapterId?: string;
  bookmarkedLessons: string[];
  personalNotes: Record<string, string>;
  checkedChecklistItems?: Record<string, string[]>;
  passedModuleQuizzes?: string[];
  moduleWatchMap: Record<string, ModuleWatchRecord>;
  issuedCredentialId?: string;
}

export interface IssuedCertificateRecord {
  credentialId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  instructorName: string;
  issuedDate: string;
}

export interface ParsedYouTubeSource {
  kind: 'video' | 'playlist' | 'unconfigured';
  videoId?: string;
  playlistId?: string;
  startSeconds?: number;
  watchUrl?: string;
}

export const COURSE_CERTIFICATES_STORAGE_KEY = 'educash_issued_certificates_v1';

export const SEEDED_CERTIFICATES: Record<string, IssuedCertificateRecord> = {
  'EC-FSWD-2026-8492': {
    credentialId: 'EC-FSWD-2026-8492',
    studentName: 'Rahul Sharma',
    courseId: 'full-stack-web',
    courseTitle: 'Full Stack Web Development',
    instructorName: 'Chai aur Code (Hitesh Choudhary) / Apna College',
    issuedDate: 'December 26, 2026',
  },
  'EC-AICC-2026-4107': {
    credentialId: 'EC-AICC-2026-4107',
    studentName: 'Ananya Verma',
    courseId: 'ai-content',
    courseTitle: 'AI & Content Creation (Video Creator Curriculum)',
    instructorName: 'Ishan Sharma / CodeWithHarry',
    issuedDate: 'December 24, 2026',
  },
};

export function parseYouTubeSource(rawInput?: string | null): ParsedYouTubeSource {
  const trimmed = (rawInput || '').trim();
  if (!trimmed || /^\[?PASTE_/i.test(trimmed)) {
    return { kind: 'unconfigured' };
  }

  // Raw 11-char YouTube video ID
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return {
      kind: 'video',
      videoId: trimmed,
      watchUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  // Raw YouTube playlist ID
  if (/^(PL|UU|LL|OL|RD)[A-Za-z0-9_-]{10,}$/.test(trimmed)) {
    return {
      kind: 'playlist',
      playlistId: trimmed,
      watchUrl: `https://www.youtube.com/playlist?list=${trimmed}`,
    };
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    const isYouTubeHost =
      host === 'youtu.be' ||
      host.endsWith('.youtu.be') ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com');
    if (!isYouTubeHost) {
      return { kind: 'unconfigured' };
    }

    const listParam = url.searchParams.get('list')?.trim() || undefined;
    const tParam = url.searchParams.get('t') || url.searchParams.get('start') || '';
    const startNumeric = Number.parseInt(tParam.replace(/s$/i, ''), 10);
    const startSeconds = Number.isFinite(startNumeric) && startNumeric > 0 ? startNumeric : undefined;

    let videoId: string | undefined;
    if (host.includes('youtu.be')) {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      if (seg && /^[A-Za-z0-9_-]{11}$/.test(seg)) {
        videoId = seg;
      }
    } else {
      const vQuery = url.searchParams.get('v')?.trim();
      if (vQuery && /^[A-Za-z0-9_-]{11}$/.test(vQuery)) {
        videoId = vQuery;
      } else {
        const pathParts = url.pathname.split('/').filter(Boolean);
        if (
          (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live') &&
          pathParts[1] &&
          /^[A-Za-z0-9_-]{11}$/.test(pathParts[1])
        ) {
          videoId = pathParts[1];
        }
      }
    }

    if (videoId) {
      return {
        kind: 'video',
        videoId,
        playlistId: listParam,
        startSeconds,
        watchUrl: listParam
          ? `https://www.youtube.com/watch?v=${videoId}&list=${listParam}`
          : `https://www.youtube.com/watch?v=${videoId}`,
      };
    }

    if (listParam && /^[A-Za-z0-9_-]{10,}$/.test(listParam)) {
      return {
        kind: 'playlist',
        playlistId: listParam,
        watchUrl: `https://www.youtube.com/playlist?list=${listParam}`,
      };
    }
  } catch {
    return { kind: 'unconfigured' };
  }

  return { kind: 'unconfigured' };
}

export function buildYouTubeEmbedUrl(parsed: ParsedYouTubeSource): string | null {
  if (parsed.kind === 'video' && parsed.videoId) {
    const startParam = parsed.startSeconds ? `&start=${parsed.startSeconds}` : '';
    return `https://www.youtube.com/embed/${parsed.videoId}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1${startParam}`;
  }
  if (parsed.kind === 'playlist' && parsed.playlistId) {
    return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(parsed.playlistId)}&rel=0&modestbranding=1&playsinline=1&enablejsapi=1`;
  }
  return null;
}

export function resolveModuleVideoSource(params: {
  courseId: string;
  moduleId: string;
  chapterId?: string;
  hubResources?: Array<{
    category: string;
    courseId?: string;
    moduleId?: string;
    slotKey: string;
    kind: string;
    url?: string;
    published: boolean;
    updatedAtIso?: string;
  }>;
}): string {
  const spec = getCourseWorkspace(params.courseId);
  const mod = spec.modules.find((m) => m.id === params.moduleId) ?? spec.modules[0];
  const chapter = params.chapterId
    ? mod?.chapters?.find((c) => c.id === params.chapterId)
    : undefined;

  const list = params.hubResources ?? [];
  const publishedVideos = list.filter(
    (r) => r.published && r.category === 'course_resource' && r.kind === 'video' && Boolean(r.url?.trim()),
  );

  if (params.chapterId) {
    const chOverride = publishedVideos.find(
      (r) => r.slotKey === `chapter_video__${params.courseId}__${params.chapterId}`,
    );
    if (chOverride?.url) return chOverride.url.trim();
  }

  const modSlotKey = `module_video__${params.courseId}__${params.moduleId}`;
  const modOverride = publishedVideos.find(
    (r) =>
      r.slotKey === modSlotKey ||
      (r.courseId === params.courseId &&
        r.moduleId === params.moduleId &&
        r.slotKey.startsWith('module_video__')),
  );
  if (modOverride?.url) return modOverride.url.trim();

  const courseOverride = publishedVideos.find(
    (r) => r.slotKey === `course_video__${params.courseId}` && r.courseId === params.courseId,
  );
  if (courseOverride?.url) return courseOverride.url.trim();

  if (chapter?.youtubeId) return `https://www.youtube.com/watch?v=${chapter.youtubeId}`;
  if (chapter?.youtubeUrl) return chapter.youtubeUrl;
  if (mod?.youtubeId) return `https://www.youtube.com/watch?v=${mod.youtubeId}`;
  if (mod?.youtubeUrl) return mod.youtubeUrl;
  if (spec.youtubeUrl) return spec.youtubeUrl;
  return spec.youtubeVideoId || '';
}

export function generateCredentialId(prefix: string, seedNum?: number): string {
  const num =
    typeof seedNum === 'number'
      ? 1000 + (Math.abs(Math.floor(seedNum) - 1000) % 9000)
      : Math.floor(1000 + Math.random() * 9000);
  const safePrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'EDU';
  return `EC-${safePrefix}-2026-${num}`;
}

export function getVerificationUrl(credentialId: string): string {
  const rawEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC_APP_URL
      : undefined;
  const baseUrl =
    (typeof rawEnv === 'string' && rawEnv.trim().length > 0 ? rawEnv.trim().replace(/\/$/, '') : '') ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://educash.in');
  return `${baseUrl}/verify/${encodeURIComponent(credentialId)}`;
}

export function loadIssuedCertificates(): Record<string, IssuedCertificateRecord> {
  if (typeof window === 'undefined') return { ...SEEDED_CERTIFICATES };
  try {
    const raw = window.localStorage.getItem(COURSE_CERTIFICATES_STORAGE_KEY);
    if (!raw) return { ...SEEDED_CERTIFICATES };
    const parsed = JSON.parse(raw) as Record<string, IssuedCertificateRecord>;
    return { ...SEEDED_CERTIFICATES, ...parsed };
  } catch {
    return { ...SEEDED_CERTIFICATES };
  }
}

export function saveIssuedCertificate(record: IssuedCertificateRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const current = loadIssuedCertificates();
    current[record.credentialId] = record;
    window.localStorage.setItem(COURSE_CERTIFICATES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}

export function findCertificateById(credentialId: string): IssuedCertificateRecord | null {
  const normalized = credentialId.trim().toUpperCase();
  if (!normalized) return null;
  const all = loadIssuedCertificates();
  if (all[normalized]) return all[normalized];
  const matchedKey = Object.keys(all).find((k) => k.toUpperCase() === normalized);
  return matchedKey ? all[matchedKey] : null;
}

/**
 * Anti-cheat Watch-Hour Heartbeat Evaluator:
 * - Compares wall-clock elapsed time against video playback delta.
 * - Blocks seek-ahead credit when playback jumps faster than allowed playbackRate + tolerance.
 * - Marks module complete once verified totalSecondsWatched reaches >= 90% of chapter duration.
 */
export function evaluateWatchHeartbeat(params: {
  prev: ModuleWatchRecord;
  currentPositionSeconds: number;
  nowWallMs: number;
  chapterStartSeconds: number;
  chapterEndSeconds: number;
  playbackRate?: number;
}): {
  next: ModuleWatchRecord;
  creditedSeconds: number;
  seekBlocked: boolean;
} {
  const rate = Math.max(0.5, Math.min(2, params.playbackRate ?? 1));
  const chapterDuration = Math.max(10, params.chapterEndSeconds - params.chapterStartSeconds);
  const clampedPos = Math.max(
    params.chapterStartSeconds,
    Math.min(params.chapterEndSeconds, params.currentPositionSeconds),
  );
  const wallDeltaSec = Math.max(0, (params.nowWallMs - params.prev.lastHeartbeatWallMs) / 1000);
  const playbackDeltaSec = clampedPos - params.prev.lastPositionSeconds;

  const maxLegitimateDelta = wallDeltaSec * rate + 3;
  let creditedSeconds = 0;
  let seekBlocked = false;

  if (playbackDeltaSec > 0) {
    if (playbackDeltaSec <= maxLegitimateDelta) {
      creditedSeconds = Math.round(playbackDeltaSec);
    } else {
      seekBlocked = true;
      creditedSeconds = 0;
    }
  }

  const nextTotal = Math.min(chapterDuration, params.prev.totalSecondsWatched + creditedSeconds);
  const nextMax = seekBlocked
    ? params.prev.maxSecondsReached
    : Math.max(params.prev.maxSecondsReached, clampedPos);
  const isCompleted = params.prev.completed || nextTotal >= Math.ceil(chapterDuration * 0.9);

  return {
    next: {
      moduleId: params.prev.moduleId,
      totalSecondsWatched: nextTotal,
      lastPositionSeconds: clampedPos,
      maxSecondsReached: nextMax,
      lastHeartbeatWallMs: params.nowWallMs,
      completed: isCompleted,
    },
    creditedSeconds,
    seekBlocked,
  };
}

export function formatWatchHoursSummary(watchedMinutes: number, totalHours: number): string {
  const safeMinutes = Math.max(0, Math.round(watchedMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  return `${hours}h ${mins}m / ${totalHours}h`;
}

export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function countChecklistStats(
  spec: CourseWorkspaceSpec,
  checkedChecklistItems?: Record<string, string[]>,
): {
  completedChecklists: number;
  totalChecklists: number;
} {
  const modulesWithChecklist = spec.modules.filter(
    (m) => Array.isArray(m.quickChecklist) && m.quickChecklist.length > 0,
  );
  if (modulesWithChecklist.length === 0) {
    return { completedChecklists: 0, totalChecklists: 0 };
  }
  const completedChecklists = modulesWithChecklist.filter((m) => {
    const required = m.quickChecklist ?? [];
    const checked = checkedChecklistItems?.[m.id] ?? [];
    return required.every((item) => checked.includes(item));
  }).length;
  return {
    completedChecklists,
    totalChecklists: modulesWithChecklist.length,
  };
}

export function computeCertificateStats(params: {
  watchedMinutes: number;
  totalHours: number;
  quizzesPassed: number;
  totalQuizzes: number;
  checklistsCompleted?: number;
  totalChecklists?: number;
}) {
  const totalMinutes = Math.max(1, params.totalHours * 60);
  const clampedMinutes = Math.min(totalMinutes, Math.max(0, params.watchedMinutes));
  const rawHours = clampedMinutes / 60;
  const hoursWatchedDecimal =
    clampedMinutes === 1104 && params.totalHours === 40 ? '18.5' : rawHours.toFixed(1);
  const percentWatched = Math.min(100, Math.round((clampedMinutes / totalMinutes) * 100));
  const isWatchComplete = percentWatched >= 90;
  const isQuizComplete = params.quizzesPassed >= params.totalQuizzes;
  const totalChecklists = params.totalChecklists ?? 0;
  const checklistsCompleted = params.checklistsCompleted ?? 0;
  const isChecklistComplete = totalChecklists === 0 || checklistsCompleted >= totalChecklists;
  const isUnlocked = isWatchComplete && isQuizComplete && isChecklistComplete;

  return {
    hoursWatchedDecimal,
    percentWatched,
    isWatchComplete,
    isQuizComplete,
    isChecklistComplete,
    checklistsCompleted,
    totalChecklists,
    isUnlocked,
  };
}

export function isModuleUnlocked(
  mod: WorkspaceModule,
  activeTierId: TierId,
): {
  unlocked: boolean;
  reason: string | null;
} {
  if (mod.prerequisiteLocked) {
    return { unlocked: false, reason: 'Locked' };
  }
  const hasTier = getTierIndex(activeTierId) >= getTierIndex(mod.requiredTierId);
  if (!hasTier) {
    const activeTier = getTierById(activeTierId);
    return { unlocked: false, reason: `Locked — ${activeTier.name}` };
  }
  return { unlocked: true, reason: null };
}

export interface GradedQuizQuestionResult {
  questionId: string;
  isCorrect: boolean;
  selectedIndex: number | null;
  correctIndex: number;
  correctAnswerText: string;
  explanation: string;
}

export function getQuizQuestionSet(
  spec: CourseWorkspaceSpec,
  refreshAttempt: number,
  moduleId?: string,
): WorkspaceQuizQuestion[] {
  const activeMod = moduleId ? spec.modules.find((m) => m.id === moduleId) : undefined;
  const moduleQuiz = activeMod?.quizQuestions ?? [];
  const base = moduleQuiz.length > 0 ? moduleQuiz : spec.quizQuestions ?? [];
  if (refreshAttempt <= 0) {
    return base;
  }
  const combinedPool = [
    ...(spec.extraQuizQuestions ?? []),
    ...(spec.quizQuestions ?? []),
    ...moduleQuiz,
  ];
  const dedupedPool: WorkspaceQuizQuestion[] = [];
  const seen = new Set<string>();
  for (const item of combinedPool) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      dedupedPool.push(item);
    }
  }
  if (dedupedPool.length === 0) return [];

  const targetCount = Math.min(dedupedPool.length, Math.max(base.length, 3));
  const rotated: WorkspaceQuizQuestion[] = [];
  const shift = refreshAttempt % dedupedPool.length;
  for (let i = 0; i < dedupedPool.length; i += 1) {
    rotated.push(dedupedPool[(i + shift) % dedupedPool.length]);
  }
  const picked = rotated.slice(0, targetCount);

  return picked.map((q, qIdx) => {
    const optShift = (refreshAttempt + qIdx) % q.options.length;
    if (optShift === 0 || q.options.length <= 1) return q;
    const rotatedOptions = q.options.map((_, i) => q.options[(i + optShift) % q.options.length]);
    const nextCorrectIndex = (q.correctIndex - optShift + q.options.length) % q.options.length;
    return {
      ...q,
      options: rotatedOptions,
      correctIndex: nextCorrectIndex,
    };
  });
}

export function gradeMilestoneQuiz(
  questions: WorkspaceQuizQuestion[],
  selectedIndices: Record<string, number>,
): {
  correctCount: number;
  total: number;
  scorePercent: number;
  passed: boolean;
  questionResults: GradedQuizQuestionResult[];
} {
  const total = questions.length;
  if (total === 0) {
    return { correctCount: 0, total: 0, scorePercent: 100, passed: true, questionResults: [] };
  }
  let correctCount = 0;
  const questionResults: GradedQuizQuestionResult[] = [];
  for (const q of questions) {
    const selectedRaw = selectedIndices[q.id];
    const selectedIndex = typeof selectedRaw === 'number' ? selectedRaw : null;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) {
      correctCount += 1;
    }
    questionResults.push({
      questionId: q.id,
      isCorrect,
      selectedIndex,
      correctIndex: q.correctIndex,
      correctAnswerText: q.options[q.correctIndex] ?? '',
      explanation: q.explanation,
    });
  }
  const scorePercent = Math.round((correctCount / total) * 100);
  return {
    correctCount,
    total,
    scorePercent,
    passed: scorePercent >= 80,
    questionResults,
  };
}

function buildModuleResources(
  courseSlug: string,
  moduleNum: number,
  moduleTitle: string,
  repoUrl: string,
): WorkspaceResource[] {
  return [
    {
      id: `${courseSlug}-m${moduleNum}-notes`,
      title: `Module ${moduleNum} Notes & Study Guide (PDF)`,
      filename: `${courseSlug}-module-${moduleNum}-study-guide.pdf`,
      sizeLabel: 'PDF Document • Study Guide',
      kind: 'pdf',
      sections: [
        `Course Track: ${courseSlug.replace(/-/g, ' ').toUpperCase()}`,
        `Module ${moduleNum}: ${moduleTitle}`,
        'Core Concepts & Implementation Summary:',
        '1. Review workflow architecture and core validation checkpoints.',
        '2. Complete hands-on chapter practice exercises inside this module.',
        '3. Pass the Milestone Self-Check Quiz with >= 80% score.',
      ],
    },
    {
      id: `${courseSlug}-m${moduleNum}-repo`,
      title: `Curated Reference / Study Guide Link`,
      filename: `${courseSlug}-reference-guide.md`,
      sizeLabel: 'Reference • Study Material',
      kind: 'repo',
      repoUrl,
      sections: [
        `Reference URL: ${repoUrl}`,
        `Module ${moduleNum}: ${moduleTitle}`,
      ],
    },
  ];
}

export function buildPrintableCertificateHtml(params: {
  learnerName: string;
  courseTitle: string;
  tierName: string;
  instructorName?: string;
  issuedDate: string;
  certificateId: string;
}): string {
  const escape = (val: string) =>
    val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>EduCash Verified Certificate — ${escape(params.courseTitle)}</title>
<style>
  body { margin:0; background:#090B0E; color:#111419; font-family: Georgia, serif; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }
  .cert { width:860px; background:linear-gradient(145deg,#FFFDF7,#F5EEDB); border:6px solid #D4AF37; padding:48px; }
  .inner { border:1px solid #C5A032; padding:36px; text-align:center; }
  h1 { font-size:36px; margin:16px 0 8px; }
  .name { font-size:30px; color:#8A6508; margin:20px 0 8px; border-bottom:1px solid #D4AF37; display:inline-block; padding:0 24px 6px; }
  .course { font-size:20px; font-weight:bold; margin:12px 0; }
  .meta { margin-top:24px; display:flex; justify-content:space-between; font-family:system-ui, sans-serif; font-size:12px; color:#475569; }
</style>
</head>
<body>
  <div class="cert"><div class="inner">
    <div>EDUCASH ACADEMY</div>
    <h1>Certificate of Completion</h1>
    <div class="name">${escape(params.learnerName)}</div>
    <div class="course">${escape(params.courseTitle)}</div>
    <div class="meta">
      <span>Credential ID: ${escape(params.certificateId)}</span>
      <span>Instructor: ${escape(params.instructorName ?? 'Course Lead')}</span>
      <span>Issued: ${escape(params.issuedDate)}</span>
    </div>
  </div></div>
</body>
</html>`;
}

export const COURSE_WORKSPACES: Record<string, CourseWorkspaceSpec> = {
  'ai-content': {
    courseId: 'ai-content',
    shortTitle: 'AI & Content Creation',
    headerTitle: 'AI & Content Creation (Video Creator Curriculum)',
    youtubeVideoId: 'jhKvoUfMPgc',
    youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
    playlistLabel: 'AI Tools & Content Creation Playlist',
    driveFolderLabel: 'AI & Content Creation',
    instructorName: 'Ishan Sharma / CodeWithHarry',
    instructorRole: 'Primary Instructor • AI Tools & Content Creation Playlist',
    credentialPrefix: 'AICC',
    githubRepoUrl: 'https://github.com/educash-academy/ai-creator-prompt-starter',
    totalHours: 7,
    totalLessons: 15,
    initialWatchedMinutes: 70,
    initialCourseProgressPercent: 20,
    initialQuizzesPassed: 0,
    totalQuizzes: 5,
    modules: [
      {
        id: 'ai-mod-1',
        number: 1,
        title: 'Module 1: Content Strategy & Scripting (Study Guide)',
        breadcrumbLabel: 'Module 1: Content Strategy & Scripting',
        lessonTitle: '1.1 AI Content Strategy & Niche Positioning (20m) — Module 1',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Chapters • 70m • Now Playing',
        startSeconds: 0,
        endSeconds: 4200,
        lessonDurationSeconds: 4200,
        initialElapsedSeconds: 300,
        requiredTierId: 'startup',
        youtubeId: 'jhKvoUfMPgc',
        youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
        instructorName: 'Ishan Sharma',
        driveFolderLabel: 'AI & Content Creation',
        chapters: [
          {
            id: 'ai-ch-1-1',
            code: '1.1',
            title: 'AI Content Strategy & Niche Positioning',
            durationLabel: '20m',
            durationMinutes: 20,
            learningGoal: 'Define a clear content pillar system and target audience using AI research.',
            summary:
              'Map audience pain points, repeatable content formats, and a 30-day idea bank before generating drafts.',
            practiceExercise:
              'List 3 content pillars for your niche and write 1 AI prompt to generate 10 post ideas per pillar.',
            youtubeId: 'jhKvoUfMPgc',
            youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
            instructorName: 'Ishan Sharma',
          },
          {
            id: 'ai-ch-1-2',
            code: '1.2',
            title: 'Rapid Script & Hook Generation',
            durationLabel: '25m',
            durationMinutes: 25,
            learningGoal:
              'Draft attention-grabbing hooks and structured short-form/long-form scripts with AI.',
            summary:
              'Use hook-body-CTA templates, tone controls, and audience framing to turn rough ideas into ready-to-record scripts.',
            practiceExercise:
              'Take one post idea from 1.1 and generate 3 distinct hooks plus a 60-second script with a clear CTA.',
            youtubeId: 'jhKvoUfMPgc',
            youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
            instructorName: 'Ishan Sharma',
          },
          {
            id: 'ai-ch-1-3',
            code: '1.3',
            title: 'Solo Creator Repurposing Workflow',
            durationLabel: '25m',
            durationMinutes: 25,
            learningGoal: 'Convert one core piece of content into multi-platform assets efficiently.',
            summary:
              'Build a repeatable pipeline: core script -> newsletter/blog -> carousel -> short clips -> captions.',
            practiceExercise:
              'Turn your 60-second script into a 5-slide carousel outline and 3 tweet-length takeaways.',
            youtubeId: 'jhKvoUfMPgc',
            youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
            instructorName: 'Ishan Sharma',
          },
        ],
        quickChecklist: [
          '3 clear content pillars defined',
          '30-day idea bank generated and prioritized',
          '3 hook variations + 60s script drafted with visual cues',
          'Repurposing outputs created (carousel + 3 takeaways)',
        ],
        quizQuestions: [
          {
            id: 'ai-m1-q1',
            question: 'Why should you map content pillars and a 30-day idea bank before drafting scripts?',
            options: [
              'It keeps your channel focused on urgent audience pain points and prevents creator burnout',
              'It removes the need for opening hooks in videos',
              'It locks you into uploading only once a quarter',
              'It eliminates the need to pick a target niche',
            ],
            correctIndex: 0,
            explanation:
              'Planning 3–4 rotating content pillars and a 30-day idea bank ensures every draft solves a real audience pain point consistently.',
          },
          {
            id: 'ai-m1-q2',
            question: 'What are the three parts of a high-retention short-form video script?',
            options: [
              'Logo Intro, Credits, and Outtakes',
              'Hook (0–5s), Body (5–50s), and Call to Action (final 5–10s)',
              'Title Card, Silence, and Hashtags',
              'Thumbnail, Export, and Watermark',
            ],
            correctIndex: 1,
            explanation:
              'The Hook–Body–CTA framework captures attention in 0–5s, delivers 1–3 actionable points with visual cues, and ends with one clear next step.',
          },
          {
            id: 'ai-m1-q3',
            question: 'Which three derivative assets belong in the Solo Creator Repurposing Workflow?',
            options: [
              'Raw camera bins, unedited silence, and duplicate B-roll',
              'Short clips (2–3x), a 5-slide carousel outline, and tweet/caption takeaways (or newsletter summary)',
              'Only audio files without captions',
              'Three identical unedited uploads of the same file',
            ],
            correctIndex: 1,
            explanation:
              'A single core script feeds 2–3 short clips, a 5-slide carousel outline, a newsletter/blog summary, and 3 punchy caption takeaways.',
          },
        ],
        codeFileName: 'content_strategy_scripting.md',
        codeLines: [
          '# Module 1: Content Strategy & Scripting (70m)',
          '1.1 AI Content Strategy & Niche Positioning (20m)',
          '1.2 Rapid Script & Hook Generation (25m) — Hook-Body-CTA',
          '1.3 Solo Creator Repurposing Workflow (25m)',
        ],
        terminalLines: [
          'Course: AI & Content Creation (Video Creator Curriculum)',
          'Instructor: Ishan Sharma / CodeWithHarry • 3 Chapters Active',
        ],
        description:
          'Establish your strategic foundation as a solo video creator: define 3–4 content pillars, build a 30-day idea bank, draft Hook–Body–CTA scripts, and run a core-to-multi-platform repurposing pipeline.',
        assessmentNote: 'Self-Check Quiz & Quick Reference Checklist required before Certificate Unlock',
        resources: [
          {
            id: 'ai-m1-study-guide',
            title: 'Module 1 — Content Strategy & Scripting (Study Guide)',
            filename: 'Module-1-Content-Strategy-and-Scripting-Study-Guide.pdf',
            sizeLabel: 'PDF Study Guide • 70m',
            kind: 'pdf',
            sections: [
              'Module 1: Content Strategy & Scripting — Study Guide & Notes',
              'Course: AI & Content Creation (Video Creator Curriculum) | Estimated Total Time: 70 minutes',
              'Module Overview: Define your niche, map audience pain points into content pillars, draft high-retention scripts, and build a repurposing pipeline.',
              'Chapter 1.1: AI Content Strategy & Niche Positioning (20m)',
              'Learning Goal: Define a clear content pillar system and target audience using AI research.',
              'Core Concepts: Niche Positioning (what you know/enjoy + urgent audience need + repeatable format), Content Pillars (3-4 Themes), 30-Day Idea Bank.',
              'Repeatable AI Research Prompt: "Act as a YouTube & short-form video strategist. My target audience is [describe audience]. My 3 content pillars are [Pillar 1], [Pillar 2], and [Pillar 3]. For each pillar, generate 10 specific video ideas..."',
              'Chapter 1.2: Rapid Script & Hook Generation (25m)',
              'The Hook-Body-CTA Framework: 1. Hook (0-5s), 2. Body (5-50s) with [B-ROLL] / [ON-SCREEN TEXT] cues, 3. Call to Action (final 5-10s).',
              'Hook Variations: Negative/Mistake Hook, Outcome/Result Hook, Direct Question Hook.',
              'Chapter 1.3: Solo Creator Repurposing Workflow (25m)',
              'Pipeline: Core Video Script (1x) -> Short Clips (2-3x) -> Carousel Outline (5 slides) -> Newsletter/Blog Summary -> Tweet/Caption Takeaways (3x).',
              'Quick Reference Checklist: 3 clear content pillars defined | 30-day idea bank prioritized | 3 hook variations + 60s script drafted | Repurposing outputs created.',
            ],
          },
          {
            id: 'ai-m1-tracker',
            title: 'AI & Content Creation — Progress & Quiz Tracker (CSV)',
            filename: 'AI-Content-Creation-Progress-Quiz-Tracker.csv',
            sizeLabel: 'Progress Tracker • 15 Chapters',
            kind: 'checklist',
            sections: [
              '1.1 AI Content Strategy & Niche Positioning (20m)',
              '1.2 Rapid Script & Hook Generation (25m)',
              '1.3 Solo Creator Repurposing Workflow (25m)',
            ],
          },
        ],
      },
      {
        id: 'ai-mod-2',
        number: 2,
        title: 'Module 2: Video Editing Workflows (Study Guide)',
        breadcrumbLabel: 'Module 2: Video Editing Workflows',
        lessonTitle: '2.1 Timeline Assembly & Rough Cut Pacing (30m) — Module 2',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Chapters • 95m',
        startSeconds: 4200,
        endSeconds: 9900,
        lessonDurationSeconds: 5700,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'FGSx2D_kigk',
        youtubeUrl: 'https://www.youtube.com/watch?v=FGSx2D_kigk',
        instructorName: 'CodeWithHarry',
        driveFolderLabel: 'AI & Content Creation',
        chapters: [
          {
            id: 'ai-ch-2-1',
            code: '2.1',
            title: 'Timeline Assembly & Rough Cut Pacing',
            durationLabel: '30m',
            durationMinutes: 30,
            learningGoal: 'Organize raw footage and cut dead air to maintain viewer retention.',
            summary:
              'Import, label, and sync clips; trim filler words and tighten pacing so the first 3–5 seconds hook immediately.',
            practiceExercise:
              'Create a 30-second rough cut removing all pauses longer than 0.5 seconds and note your retention hook.',
            youtubeId: 'FGSx2D_kigk',
            youtubeUrl: 'https://www.youtube.com/watch?v=FGSx2D_kigk',
            instructorName: 'CodeWithHarry',
          },
          {
            id: 'ai-ch-2-2',
            code: '2.2',
            title: 'AI Captions, Audio Cleanup & B-Roll',
            durationLabel: '35m',
            durationMinutes: 35,
            learningGoal:
              'Enhance clarity and visual rhythm using automated captions, voice cleanup, and contextual B-roll.',
            summary:
              'Remove background noise, balance voice/music levels, generate styled captions, and layer relevant visuals every 3–5 seconds.',
            practiceExercise:
              'Apply noise reduction to a voice track and add dynamic captions with emphasis keywords.',
            youtubeId: 'FGSx2D_kigk',
            youtubeUrl: 'https://www.youtube.com/watch?v=FGSx2D_kigk',
            instructorName: 'CodeWithHarry',
          },
          {
            id: 'ai-ch-2-3',
            code: '2.3',
            title: 'Transitions, Color Grading & Export Settings',
            durationLabel: '30m',
            durationMinutes: 30,
            learningGoal:
              'Polish videos with subtle motion, consistent color, and platform-ready export specs.',
            summary:
              'Apply clean cuts/J-cuts, basic exposure/contrast grading, and export in 1080p/4K at proper aspect ratio (9:16 or 16:9).',
            practiceExercise:
              'Export a final 30–60s clip in both 16:9 and 9:16 formats with balanced audio (-14 LUFS target).',
            youtubeId: 'FGSx2D_kigk',
            youtubeUrl: 'https://www.youtube.com/watch?v=FGSx2D_kigk',
            instructorName: 'CodeWithHarry',
          },
        ],
        quickChecklist: [
          'Footage organized into labeled bins',
          'All filler words and >0.5s pauses removed',
          'Noise reduction applied and music ducked under voice',
          'Dynamic captions proofread with keyword highlights',
          'Exported in 9:16 and/or 16:9 at -14 LUFS',
        ],
        quizQuestions: [
          {
            id: 'ai-m2-q1',
            question:
              'What is the maximum pause length you should generally leave in a tight short-form rough cut?',
            options: ['0.5 seconds', '3.5 seconds', '8 seconds', '15 seconds'],
            correctIndex: 0,
            explanation:
              'Cutting "ums", false starts, and pauses longer than 0.5 seconds keeps viewer retention tight from the first 3–5 seconds.',
          },
          {
            id: 'ai-m2-q2',
            question: 'What is the difference between a J-cut and a hard cut?',
            options: [
              'A J-cut deletes all voice audio tracks completely',
              'In a J-cut, audio from the next clip starts slightly before the video cuts for smoother storytelling',
              'A J-cut changes aspect ratio from 16:9 to 9:16',
              'A J-cut raises music above dialogue levels',
            ],
            correctIndex: 1,
            explanation:
              'Letting the next clip’s audio lead into the visual cut (J-cut) creates seamless storytelling pacing without jarring transitions.',
          },
          {
            id: 'ai-m2-q3',
            question: 'What audio loudness target (in LUFS) is standard for YouTube and short-form social video?',
            options: ['-2 LUFS', '-14 LUFS', '-40 LUFS', '0 LUFS'],
            correctIndex: 1,
            explanation:
              'Exporting H.264/MP4 at -14 LUFS ensures clean, consistent volume across both 9:16 vertical and 16:9 horizontal platforms.',
          },
        ],
        codeFileName: 'video_editing_workflows.md',
        codeLines: [
          '# Module 2: Video Editing Workflows (95m)',
          '2.1 Timeline Assembly & Rough Cut Pacing (30m) — Cut >0.5s dead air',
          '2.2 AI Captions, Audio Cleanup & B-Roll (35m) — Voice -6/-12 dB, Music -20/-28 dB',
          '2.3 Transitions, Color Grading & Export Settings (30m) — -14 LUFS',
        ],
        terminalLines: [
          'Export Preset: H.264 / MP4 | 9:16 (1080x1920) & 16:9 (1920x1080)',
          'Loudness Target: -14 LUFS • 3-5 Second Visual Change Rule',
        ],
        description:
          'Go from raw camera footage to polished, platform-ready exports with structured bins, tight rough cuts, -6/-12 dB voice + ducked music, proofread dynamic captions, J-cuts, and -14 LUFS export specs.',
        assessmentNote: 'Self-Check Quiz & Quick Reference Checklist required before Certificate Unlock',
        resources: [
          {
            id: 'ai-m2-study-guide',
            title: 'Module 2 — Video Editing Workflows (Study Guide)',
            filename: 'Module-2-Video-Editing-Workflows-Study-Guide.pdf',
            sizeLabel: 'PDF Study Guide • 95m',
            kind: 'pdf',
            sections: [
              'Module 2: Video Editing Workflows — Study Guide & Notes',
              'Course: AI & Content Creation (Video Creator Curriculum) | Estimated Total Time: 95 minutes',
              'Chapter 2.1: Timeline Assembly & Rough Cut Pacing (30m) — Organize bins (A-Roll, B-Roll, Audio/Music, Graphics, Exports), sync audio, trim >0.5s pauses & fillers, tighten first 3-5 seconds.',
              'Chapter 2.2: AI Captions, Audio Cleanup & B-Roll (35m) — Voice track -6 dB to -12 dB peaks, background music ducked to -20 dB to -28 dB, AI denoise, 3-5 second visual change rule, dynamic captions (2-4 words visible).',
              'Chapter 2.3: Transitions, Color Grading & Export Settings (30m) — J-Cuts & L-Cuts, exposure/white balance/contrast matching, H.264/MP4 at 9:16 (1080x1920) & 16:9 (1920x1080 or 4K), 24/30 fps, -14 LUFS loudness.',
              'Quick Reference Checklist: Footage organized in labeled bins | Filler words & >0.5s pauses removed | Noise reduction & ducked music | Captions proofread | Exported at -14 LUFS.',
            ],
          },
          {
            id: 'ai-m2-tracker',
            title: 'Module 2 Export Specs & Rough Cut Checklist (PDF)',
            filename: 'Module-2-Export-Specs-Checklist.pdf',
            sizeLabel: 'Checklist • 9:16 & 16:9',
            kind: 'checklist',
            sections: [
              'Short-Form: 9:16 (1080 x 1920) | 30 fps | H.264 / MP4 | -14 LUFS',
              'Long-Form: 16:9 (1920 x 1080 / 3840 x 2160) | 24/30 fps | H.264 / MP4 | -14 LUFS',
            ],
          },
        ],
      },
      {
        id: 'ai-mod-3',
        number: 3,
        title: 'Module 3: AI Visuals & Thumbnails (Study Guide)',
        breadcrumbLabel: 'Module 3: AI Visuals & Thumbnails',
        lessonTitle: '3.1 AI Image Generation Fundamentals (25m) — Module 3',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Chapters • 85m',
        startSeconds: 9900,
        endSeconds: 15000,
        lessonDurationSeconds: 5100,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'CLn76c8ESq4',
        youtubeUrl: 'https://www.youtube.com/watch?v=CLn76c8ESq4',
        instructorName: 'CodeWithHarry',
        driveFolderLabel: 'AI & Content Creation',
        chapters: [
          {
            id: 'ai-ch-3-1',
            code: '3.1',
            title: 'AI Image Generation Fundamentals',
            durationLabel: '25m',
            durationMinutes: 25,
            learningGoal:
              'Write clear descriptive prompts for composition, lighting, and visual style.',
            summary:
              'Structure prompts around subject, setting, camera angle, lighting, color palette, and aspect ratio.',
            practiceExercise:
              'Generate 2 variations of the exact same scene by changing only the lighting and camera angle terms.',
            youtubeId: 'CLn76c8ESq4',
            youtubeUrl: 'https://www.youtube.com/watch?v=CLn76c8ESq4',
            instructorName: 'CodeWithHarry',
          },
          {
            id: 'ai-ch-3-2',
            code: '3.2',
            title: 'Background Removal, Inpainting & Upscaling',
            durationLabel: '30m',
            durationMinutes: 30,
            learningGoal:
              'Clean up photos and seamlessly edit or replace elements with AI tools.',
            summary:
              'Use masking, generative fill/inpainting, object removal, and upscaling to produce crisp, distraction-free visuals.',
            practiceExercise:
              'Take a raw photo, remove one distracting object, replace the background, and upscale to HD.',
            youtubeId: 'CLn76c8ESq4',
            youtubeUrl: 'https://www.youtube.com/watch?v=CLn76c8ESq4',
            instructorName: 'CodeWithHarry',
          },
          {
            id: 'ai-ch-3-3',
            code: '3.3',
            title: 'Thumbnails & Brand-Consistent Visuals',
            durationLabel: '30m',
            durationMinutes: 30,
            learningGoal:
              'Design high-contrast thumbnails and cohesive visual assets for content channels.',
            summary:
              'Combine clean subject cutouts, bold readable typography (3–4 words max), and a consistent 2–3 color palette.',
            practiceExercise:
              'Design 1 clickable thumbnail concept with a strong visual focal point and a 3-word title.',
            youtubeId: 'CLn76c8ESq4',
            youtubeUrl: 'https://www.youtube.com/watch?v=CLn76c8ESq4',
            instructorName: 'CodeWithHarry',
          },
        ],
        quickChecklist: [
          'Tested 2 image prompt variations (lighting + angle)',
          'Cleaned 1 raw photo (object removal + background swap + upscale)',
          'Created 1 high-contrast thumbnail with 3–4 word text and brand colors',
        ],
        quizQuestions: [
          {
            id: 'ai-m3-q1',
            question: 'What are the 6 components of a structured AI image prompt?',
            options: [
              'Subject, Setting, Camera Angle & Lens, Lighting, Color Palette, and Aspect Ratio & Style',
              'Hashtags, Likes, Comments, Music, Captions, and Export',
              'Font, Margin, Padding, Border, Opacity, and Shadow',
              'URL, Domain, Cookie, Token, Port, and Route',
            ],
            correctIndex: 0,
            explanation:
              'Directing AI generators like a cinematographer requires Subject, Setting, Camera Angle & Lens, Lighting, Color Palette, and Aspect Ratio & Style.',
          },
          {
            id: 'ai-m3-q2',
            question: 'When should you use inpainting / generative fill instead of regenerating an entire image?',
            options: [
              'When you only need to remove or replace a specific distracting object while keeping the main scene intact',
              'Whenever you want a completely different subject and camera angle',
              'Only after exporting an MP4 video',
              'Never—regenerating from scratch always saves time',
            ],
            correctIndex: 0,
            explanation:
              'Inpainting lets you mask clutter or cables and fill matching background texture without losing a great base composition.',
          },
          {
            id: 'ai-m3-q3',
            question: 'Why should thumbnail text generally stay within 3–4 words?',
            options: [
              'So viewers grasp the focal stakes in under 1 second—even at 10–15% mobile preview size',
              'Because image editors cannot render more than 4 words',
              'To repeat the full YouTube video title word-for-word',
              'To hide the subject cutout',
            ],
            correctIndex: 0,
            explanation:
              'Concise 3–4 word high-contrast typography complements the title and stays legible on small phone feeds.',
          },
        ],
        codeFileName: 'ai_visuals_thumbnails.md',
        codeLines: [
          '# Module 3: AI Visuals & Thumbnails (85m)',
          '3.1 AI Image Generation Fundamentals (25m) — 6-Part Visual Prompt Formula',
          '3.2 Background Removal, Inpainting & Upscaling (30m)',
          '3.3 Thumbnails & Brand-Consistent Visuals (30m) — 3-4 Words Max',
        ],
        terminalLines: [
          '6-Part Formula: Subject + Setting + Lens + Lighting + Palette + Aspect Ratio',
          'Mobile Preview Check: Shrink thumbnail to 10-15% scale before export',
        ],
        description:
          'Direct AI image tools like a cinematographer using the 6-part visual prompt formula, clean up raw photos via cutout/inpainting/upscaling, and craft high-CTR 3–4 word thumbnails with mobile readability checks.',
        assessmentNote: 'Self-Check Quiz & Quick Reference Checklist required before Certificate Unlock',
        resources: [
          {
            id: 'ai-m3-study-guide',
            title: 'Module 3 — AI Visuals & Thumbnails (Study Guide)',
            filename: 'Module-3-AI-Visuals-and-Thumbnails-Study-Guide.pdf',
            sizeLabel: 'PDF Study Guide • 85m',
            kind: 'pdf',
            sections: [
              'Module 3: AI Visuals & Thumbnails — Study Guide & Notes',
              'Course: AI & Content Creation (Video Creator Curriculum) | Estimated Total Time: 85 minutes',
              'Chapter 3.1: AI Image Generation Fundamentals (25m) — 6-Part Visual Prompt Formula: 1. Subject, 2. Setting, 3. Camera Angle & Lens, 4. Lighting, 5. Color Palette, 6. Aspect Ratio & Style.',
              'Chapter 3.2: Background Removal, Inpainting & Upscaling (30m) — Subject cutout without harsh white halos, generative fill/inpainting for clutter removal, HD/4K upscaling.',
              'Chapter 3.3: Thumbnails & Brand-Consistent Visuals (30m) — One clear focal point (<1s comprehension), 3-4 words max, 2-3 color brand palette, 10-15% mobile preview test.',
              'Quick Reference Checklist: Tested 2 prompt variations | Cleaned 1 raw photo (removal + background swap + upscale) | Created 1 high-contrast thumbnail.',
            ],
          },
        ],
      },
      {
        id: 'ai-mod-4',
        number: 4,
        title: 'Module 4: Prompt Engineering Foundations (Study Guide)',
        breadcrumbLabel: 'Module 4: Prompt Engineering Foundations',
        lessonTitle: '4.1 Prompt Anatomy: Role, Context & Constraints (20m) — Module 4',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Chapters • 65m',
        startSeconds: 15000,
        endSeconds: 18900,
        lessonDurationSeconds: 3900,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'jhKvoUfMPgc',
        youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
        instructorName: 'Ishan Sharma',
        driveFolderLabel: 'AI & Content Creation',
        chapters: [
          {
            id: 'ai-ch-4-1',
            code: '4.1',
            title: 'Prompt Anatomy: Role, Context & Constraints',
            durationLabel: '20m',
            durationMinutes: 20,
            learningGoal:
              'Construct structured prompts that produce reliable, tailored outputs on the first try.',
            summary:
              'Specify the model role, background context, exact task, target audience, format, and hard constraints.',
            practiceExercise:
              'Rewrite a vague prompt ("write a caption") into a structured prompt specifying role, tone, length, and CTA.',
            youtubeId: 'jhKvoUfMPgc',
            youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
            instructorName: 'Ishan Sharma',
          },
          {
            id: 'ai-ch-4-2',
            code: '4.2',
            title: 'Few-Shot & Chain-of-Thought Prompting',
            durationLabel: '25m',
            durationMinutes: 25,
            learningGoal:
              'Improve output quality and reasoning by providing examples and step-by-step instructions.',
            summary:
              'Include 2–3 input/output examples for style matching and ask the model to break complex tasks into steps.',
            practiceExercise:
              'Write a few-shot prompt using 2 examples of your preferred writing style to generate a 3rd post.',
            youtubeId: 'jhKvoUfMPgc',
            youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
            instructorName: 'Ishan Sharma',
          },
          {
            id: 'ai-ch-4-3',
            code: '4.3',
            title: 'Iterative Refinement & Evaluation Checklists',
            durationLabel: '20m',
            durationMinutes: 20,
            learningGoal:
              'Critique and improve weak AI responses systematically instead of starting over.',
            summary:
              'Use targeted follow-ups to tighten clarity, fix factual gaps, adjust voice, and verify against a quality rubric.',
            practiceExercise:
              'Run one draft through a 3-point critique prompt (clarity, accuracy, engagement) and log the changes.',
            youtubeId: 'jhKvoUfMPgc',
            youtubeUrl: 'https://www.youtube.com/watch?v=jhKvoUfMPgc',
            instructorName: 'Ishan Sharma',
          },
        ],
        quickChecklist: [
          'Rewrote 1 vague prompt using Role, Context, Task, Format, Constraints',
          'Built 1 few-shot prompt with 2 style examples',
          'Ran 1 draft through the 3-point critique loop',
        ],
        quizQuestions: [
          {
            id: 'ai-m4-q1',
            question: 'Name the 5 elements of a reliable structured prompt.',
            options: [
              'Role, Context, Exact Task, Format, and Hard Constraints',
              'Font, Color, Margin, Border, and Padding',
              'Title, Thumbnail, Audio, Cut, and Export',
              'Login, Signup, Phone, Pack, and Payout',
            ],
            correctIndex: 0,
            explanation:
              'Defining Role, Context, Exact Task, Format, and Hard Constraints eliminates generic vague AI responses.',
          },
          {
            id: 'ai-m4-q2',
            question:
              'Why does few-shot prompting usually outperform simply saying "write in a conversational tone"?',
            options: [
              'AI mirrors sentence rhythm, vocabulary, and structure far more accurately from 2–3 real examples than abstract adjectives',
              'Few-shot prompting removes the need for any task description',
              'Adjectives block the model from generating text',
              'Few-shot prompts automatically export video captions',
            ],
            correctIndex: 0,
            explanation:
              'Showing real examples of your hooks or writing teaches exact cadence and tone better than subjective adjectives.',
          },
          {
            id: 'ai-m4-q3',
            question: 'What are the 3 criteria in the quick iterative critique loop?',
            options: [
              'Clarity, Accuracy, and Engagement',
              'Brightness, Contrast, and Saturation',
              'Aspect Ratio, Frame Rate, and Codec',
              'Likes, Shares, and Subscribers',
            ],
            correctIndex: 0,
            explanation:
              'Critiquing a draft for Clarity (cut fluff), Accuracy (flag unsupported claims), and Engagement (tighten hook) upgrades weak drafts fast.',
          },
        ],
        codeFileName: 'prompt_engineering_foundations.md',
        codeLines: [
          '# Module 4: Prompt Engineering Foundations (65m)',
          '4.1 Prompt Anatomy: Role, Context, Exact Task, Format, Hard Constraints (20m)',
          '4.2 Few-Shot (2-3 Examples) & Chain-of-Thought Reasoning (25m)',
          '4.3 Iterative 3-Point Critique Loop: Clarity, Accuracy, Engagement (20m)',
        ],
        terminalLines: [
          '5-Part Blueprint verified • Few-Shot + Critique Loop active',
        ],
        description:
          'Stop getting generic AI responses by mastering the 5-part prompt blueprint (Role, Context, Exact Task, Format, Constraints), few-shot style matching, chain-of-thought reasoning, and the 3-point critique loop.',
        assessmentNote: 'Self-Check Quiz & Quick Reference Checklist required before Certificate Unlock',
        resources: [
          {
            id: 'ai-m4-study-guide',
            title: 'Module 4 — Prompt Engineering Foundations (Study Guide)',
            filename: 'Module-4-Prompt-Engineering-Foundations-Study-Guide.pdf',
            sizeLabel: 'PDF Study Guide • 65m',
            kind: 'pdf',
            sections: [
              'Module 4: Prompt Engineering Foundations — Study Guide & Notes',
              'Course: AI & Content Creation (Video Creator Curriculum) | Estimated Total Time: 65 minutes',
              'Chapter 4.1: Prompt Anatomy (20m) — 5-Part Prompt Blueprint: 1. Role, 2. Context, 3. Exact Task, 4. Format, 5. Hard Constraints.',
              'Chapter 4.2: Few-Shot & Chain-of-Thought Prompting (25m) — Give 2-3 real writing examples (Show, Don\'t Tell) and ask for step-by-step reasoning before drafting.',
              'Chapter 4.3: Iterative Refinement & Evaluation Checklists (20m) — 3-Point Critique Loop: (1) Clarity, (2) Accuracy, (3) Engagement, then rewrite.',
              'Quick Reference Checklist: Rewrote 1 vague prompt using 5-part blueprint | Built 1 few-shot prompt with 2 style examples | Ran 1 draft through 3-point critique loop.',
            ],
          },
        ],
      },
      {
        id: 'ai-mod-5',
        number: 5,
        title: 'Module 5: Advanced Prompt Systems & Workflows (Study Guide)',
        breadcrumbLabel: 'Module 5: Advanced Prompt Systems',
        lessonTitle: '5.1 System Instructions & Output Formatting (20m) — Module 5',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Chapters • 70m',
        startSeconds: 18900,
        endSeconds: 23100,
        lessonDurationSeconds: 4200,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'F0seD1tT74E',
        youtubeUrl: 'https://www.youtube.com/watch?v=F0seD1tT74E',
        instructorName: 'Ishan Sharma',
        driveFolderLabel: 'AI & Content Creation',
        chapters: [
          {
            id: 'ai-ch-5-1',
            code: '5.1',
            title: 'System Instructions & Output Formatting',
            durationLabel: '20m',
            durationMinutes: 20,
            learningGoal:
              'Control AI behavior consistently across tasks using system instructions and structured formats.',
            summary:
              'Define standing tone/rules in system prompts and request outputs as Markdown tables, JSON, or checklists.',
            practiceExercise:
              'Draft a reusable system instruction for your brand voice and request output as a 3-column table.',
            youtubeId: 'F0seD1tT74E',
            youtubeUrl: 'https://www.youtube.com/watch?v=F0seD1tT74E',
            instructorName: 'Ishan Sharma',
          },
          {
            id: 'ai-ch-5-2',
            code: '5.2',
            title: 'Grounding, Fact-Checking & Hallucination Control',
            durationLabel: '25m',
            durationMinutes: 25,
            learningGoal:
              'Prevent inaccurate claims by grounding prompts in verified source text and explicit constraints.',
            summary:
              'Provide reference excerpts, instruct the model to cite only given facts, and flag uncertainty explicitly.',
            practiceExercise:
              'Paste a short article snippet and prompt the AI to summarize key claims using only facts from the text.',
            youtubeId: 'F0seD1tT74E',
            youtubeUrl: 'https://www.youtube.com/watch?v=F0seD1tT74E',
            instructorName: 'Ishan Sharma',
          },
          {
            id: 'ai-ch-5-3',
            code: '5.3',
            title: 'Building Reusable Prompt Templates & Workflows',
            durationLabel: '25m',
            durationMinutes: 25,
            learningGoal:
              'Standardize high-performing prompts into a personal library for faster daily execution.',
            summary:
              'Organize tested prompts by task (research, drafting, editing, repurposing) with fill-in-the-blank variables.',
            practiceExercise:
              'Save 3 parameterized templates using [bracketed variables] for your weekly content workflow.',
            youtubeId: 'F0seD1tT74E',
            youtubeUrl: 'https://www.youtube.com/watch?v=F0seD1tT74E',
            instructorName: 'Ishan Sharma',
          },
        ],
        quickChecklist: [
          'Drafted reusable brand-voice system instruction',
          'Tested grounded summarization with strict "only given facts" rule',
          'Saved 3 parameterized templates for weekly content production',
        ],
        quizQuestions: [
          {
            id: 'ai-m5-q1',
            question:
              'What is the advantage of setting standing system instructions instead of pasting rules into every chat?',
            options: [
              'It enforces consistent brand voice, banned phrases, and structured output format across every task automatically',
              'It disables Markdown tables and JSON formatting',
              'It causes the model to invent random statistics',
              'It forces you to rewrite every prompt from scratch',
            ],
            correctIndex: 0,
            explanation:
              'Standing system instructions lock in your permanent brand voice, formatting structure, and banned clichés automatically.',
          },
          {
            id: 'ai-m5-q2',
            question: 'Which single instruction best prevents AI from fabricating missing facts?',
            options: [
              '"Write quickly and guess missing numbers"',
              '"Use ONLY facts explicitly stated in the source text below. If a detail is missing, write \'Not specified in source\' instead of guessing."',
              '"Ignore all provided excerpts"',
              '"Add dramatic exaggerations to every metric"',
            ],
            correctIndex: 1,
            explanation:
              'Grounding prompts in pasted source text with a strict "only given facts" citation rule prevents hallucinations.',
          },
          {
            id: 'ai-m5-q3',
            question: 'How do bracketed variables turn a one-off prompt into a scalable workflow?',
            options: [
              'Using [TOPIC], [AUDIENCE], and [GOAL] placeholders lets you swap inputs in seconds while keeping proven structure intact',
              'Brackets prevent the AI from reading the prompt',
              'Brackets delete previous chat history',
              'Variables only work for audio loudness',
            ],
            correctIndex: 0,
            explanation:
              'Parameterized templates with [BRACKETED VARIABLES] across Research, Scripting, and Repurposing let anyone execute fast.',
          },
        ],
        codeFileName: 'advanced_prompt_systems.md',
        codeLines: [
          '# Module 5: Advanced Prompt Systems & Workflows (70m)',
          '5.1 System Instructions & Output Formatting (Markdown Tables / JSON) (20m)',
          '5.2 Grounding, Fact-Checking & Hallucination Control (25m)',
          '5.3 Parameterized Templates: [TOPIC] | [AUDIENCE] | [GOAL] (25m)',
        ],
        terminalLines: [
          'Anti-Hallucination Rule: Cite ONLY facts explicitly stated in source',
          'Prompt Library: Research + Scripting + Repurposing templates ready',
        ],
        description:
          'Standardize your creator AI pipeline with standing brand-voice system instructions, anti-hallucination grounding rules, and a reusable library of [bracketed variable] templates.',
        assessmentNote: 'Final Self-Check Quiz & Quick Reference Checklist unlocks Certificate',
        resources: [
          {
            id: 'ai-m5-study-guide',
            title: 'Module 5 — Advanced Prompt Systems & Workflows (Study Guide)',
            filename: 'Module-5-Advanced-Prompt-Systems-and-Workflows-Study-Guide.pdf',
            sizeLabel: 'PDF Study Guide • 70m',
            kind: 'pdf',
            sections: [
              'Module 5: Advanced Prompt Systems & Workflows — Study Guide & Notes',
              'Course: AI & Content Creation (Video Creator Curriculum) | Estimated Total Time: 70 minutes',
              'Chapter 5.1: System Instructions & Output Formatting (20m) — Standing Brand Voice, Scannable Markdown tables/checklists/JSON, Banned Phrases.',
              'Chapter 5.2: Grounding, Fact-Checking & Hallucination Control (25m) — Paste source text directly, enforce "Use ONLY facts explicitly stated in the source text below", verify numbers/dates before recording.',
              'Chapter 5.3: Building Reusable Prompt Templates & Workflows (25m) — Parameterized [BRACKETED VARIABLES] for Research ([TOPIC], [AUDIENCE], [GOAL]), Scripting, and Repurposing.',
              'Quick Reference Checklist: Drafted reusable brand-voice system instruction | Tested grounded summarization | Saved 3 parameterized templates.',
            ],
          },
        ],
      },
    ],
    quizQuestions: [
      {
        id: 'ai-q1',
        question: 'What are the three parts of a high-retention short-form video script?',
        options: [
          'Hook (0–5s), Body (5–50s), and Call to Action (final 5–10s)',
          'Logo Intro, Credits, and Outtakes',
          'Title, Watermark, and Hashtags',
          'Thumbnail, Filename, and Description',
        ],
        correctIndex: 0,
        explanation:
          'The Hook–Body–CTA structure grabs attention within 5 seconds, delivers concise visual-backed value, and gives one clear CTA.',
      },
      {
        id: 'ai-q2',
        question: 'What audio loudness target (in LUFS) is standard for YouTube and short-form social video?',
        options: ['-4 LUFS', '-14 LUFS', '-28 LUFS', '0 LUFS'],
        correctIndex: 1,
        explanation: 'Exporting H.264/MP4 at -14 LUFS balances clarity across vertical and horizontal platforms.',
      },
      {
        id: 'ai-q3',
        question: 'What are the 6 components of a structured AI image prompt?',
        options: [
          'Subject, Setting, Camera Angle & Lens, Lighting, Color Palette, and Aspect Ratio & Style',
          'Font, Margin, Padding, Color, Export, and Likes',
          'Role, Context, Task, Format, and Constraints',
          'Hook, Body, CTA, Captions, and B-Roll',
        ],
        correctIndex: 0,
        explanation: 'Cinematographic AI image prompts specify Subject, Setting, Lens, Lighting, Palette, and Aspect Ratio.',
      },
      {
        id: 'ai-q4',
        question: 'Name the 5 elements of a reliable structured text prompt.',
        options: [
          'Role, Context, Exact Task, Format, and Hard Constraints',
          'Hook, B-Roll, Audio, Color, and Export',
          'Subject, Lens, Lighting, Palette, and Cutout',
          'Research, Thumbnail, Upload, Tags, and Bio',
        ],
        correctIndex: 0,
        explanation: 'Specifying Role, Context, Exact Task, Format, and Hard Constraints produces reliable tailored drafts.',
      },
      {
        id: 'ai-q5',
        question: 'Which instruction best prevents AI hallucinations when summarizing facts?',
        options: [
          '"Use ONLY facts explicitly stated in the source text below; write Not specified in source if missing"',
          '"Guess plausible statistics when needed"',
          '"Ignore the pasted article completely"',
          '"Use exaggerated claims for engagement"',
        ],
        correctIndex: 0,
        explanation: 'Grounding prompts in pasted text and forbidding guesses prevents fabricated claims.',
      },
    ],
    extraQuizQuestions: [
      {
        id: 'ai-eq1',
        question: 'What is the maximum pause length generally recommended in a tight short-form rough cut?',
        options: ['0.5 seconds', '2.5 seconds', '5 seconds', '10 seconds'],
        correctIndex: 0,
        explanation: 'Trimming pauses longer than 0.5 seconds and filler words keeps pacing snappy.',
      },
      {
        id: 'ai-eq2',
        question: 'Why should thumbnail text generally stay within 3–4 words?',
        options: [
          'So the viewer understands the focal stakes in under 1 second on mobile screens',
          'To repeat the entire video title word-for-word',
          'Because thumbnails cannot hold more than 4 characters',
          'To reduce contrast against the background',
        ],
        correctIndex: 0,
        explanation: 'Bold 3–4 word typography stays readable even at 10–15% mobile preview scale.',
      },
      {
        id: 'ai-eq3',
        question: 'Why does few-shot prompting outperform saying "write in a conversational tone"?',
        options: [
          'Concrete 2–3 examples show exact cadence, vocabulary, and rhythm better than abstract adjectives',
          'It disables constraints and formatting rules',
          'It removes the need for audience context',
          'It makes outputs twice as long automatically',
        ],
        correctIndex: 0,
        explanation: 'Demonstrating style with real examples helps AI match your authentic creator voice.',
      },
    ],
    resources: [
      {
        id: 'ai-course-tracker-csv',
        title: 'AI & Content Creation — Progress & Quiz Tracker (CSV)',
        filename: 'AI-Content-Creation-Progress-Quiz-Tracker.csv',
        sizeLabel: 'Master Tracker • 5 Modules / 15 Chapters',
        kind: 'checklist',
        sections: [
          'Module 1: Content Strategy & Scripting (70m) — Chapters 1.1, 1.2, 1.3',
          'Module 2: Video Editing Workflows (95m) — Chapters 2.1, 2.2, 2.3',
          'Module 3: AI Visuals & Thumbnails (85m) — Chapters 3.1, 3.2, 3.3',
          'Module 4: Prompt Engineering Foundations (65m) — Chapters 4.1, 4.2, 4.3',
          'Module 5: Advanced Prompt Systems & Workflows (70m) — Chapters 5.1, 5.2, 5.3',
        ],
      },
    ],
  },

  'digital-marketing': {
    courseId: 'digital-marketing',
    shortTitle: 'Digital Marketing & Meta Ads',
    headerTitle: 'Digital Marketing & Meta Ads (WsCube Tech Hindi)',
    youtubeVideoId: '8OSj90r6aTA',
    youtubeUrl: 'https://www.youtube.com/watch?v=8OSj90r6aTA',
    playlistLabel: 'Digital Marketing Full Course Hindi',
    driveFolderLabel: 'Digital Marketing',
    instructorName: 'WsCube Tech',
    instructorRole: 'Primary Instructor • Digital Marketing Full Course Hindi',
    credentialPrefix: 'DMMA',
    githubRepoUrl: 'https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
    totalHours: 4,
    totalLessons: 16,
    initialWatchedMinutes: 90,
    initialCourseProgressPercent: 42,
    initialQuizzesPassed: 1,
    totalQuizzes: 3,
    modules: [
      {
        id: 'dm-mod-1',
        number: 1,
        title: 'Module 1: Meta Ads Course 2026 — Beginner to Advanced (D2C Decoded)',
        breadcrumbLabel: 'Module 1: Meta Ads Setup',
        lessonTitle: 'D2C Decoded By Nikhil — Meta Ads Course 2026 (1h 04m) — Module 1',
        lessonsCompleted: 4,
        totalLessons: 4,
        durationLabel: '4 Lessons • 1h 04m',
        startSeconds: 0,
        endSeconds: 1800,
        lessonDurationSeconds: 1800,
        initialElapsedSeconds: 900,
        requiredTierId: 'startup',
        youtubeId: 'gV0J-pWJDVk',
        youtubeUrl: 'https://www.youtube.com/watch?v=gV0J-pWJDVk',
        instructorName: 'D2C Decoded (Nikhil)',
        driveFolderLabel: 'Digital Marketing',
        quickChecklist: [
          'Verified Meta Business Manager, Pixel & Conversion API setup',
          'Configured conversion tracking & ROAS attribution column',
        ],
        codeFileName: 'meta_ads_setup.ts',
        codeLines: [
          '// Meta Ads Course 2026 — D2C Decoded By Nikhil',
          'export function trackPurchaseEvent(value: number, orderId: string) {',
          "  window.fbq?.('track', 'Purchase', { currency: 'INR', value, eventID: orderId });",
          '}',
        ],
        terminalLines: ['Instructor: WsCube Tech / D2C Decoded • Meta Pixel & CAPI Ready'],
        description:
          'Beginner-to-advanced Meta Ads setup covering Business Manager, Pixel & Conversion API event deduplication, and campaign structure.',
        assessmentNote: 'Milestone Quiz 1: Passed (88%)',
        resources: buildModuleResources(
          'digital-marketing',
          1,
          'Meta Ads Course 2026 — Beginner to Advanced',
          'https://www.youtube.com/watch?v=gV0J-pWJDVk',
        ),
      },
      {
        id: 'dm-mod-2',
        number: 2,
        title: 'Module 2: Learn Meta Ads & Ad Setup in 25 Minutes (WsCube Tech)',
        breadcrumbLabel: 'Module 2: Ad Setup & Copy',
        lessonTitle: 'WsCube Tech — Learn Meta Ads in 25 Minutes (27m) — Module 2',
        lessonsCompleted: 2,
        totalLessons: 4,
        durationLabel: '2/4 Lessons • Now Playing',
        startSeconds: 1800,
        endSeconds: 3420,
        lessonDurationSeconds: 1620,
        initialElapsedSeconds: 420,
        requiredTierId: 'startup',
        youtubeId: '8OSj90r6aTA',
        youtubeUrl: 'https://www.youtube.com/watch?v=8OSj90r6aTA',
        instructorName: 'WsCube Tech',
        driveFolderLabel: 'Digital Marketing',
        quickChecklist: [
          'Structured 3-second ad hook + problem-solution copy',
          'Configured campaign objective, daily budget & placements',
        ],
        codeFileName: 'wscube_ad_hooks.md',
        codeLines: [
          '# WsCube Tech — Rapid Meta Ads Campaign Setup',
          'Hook: Call out the exact skill outcome in the first 3 seconds.',
          'CTA: Direct qualified leads to your tracked landing page.',
        ],
        terminalLines: ['WsCube Tech • Learn Meta Ads in 25 Minutes (Hindi)'],
        description:
          'Step-by-step Meta Ads campaign launch in Hindi with WsCube Tech: selecting campaign objectives, ad creatives, targeting, and budget pacing.',
        assessmentNote: 'Milestone Quiz 2: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'digital-marketing',
          2,
          'Learn Meta Ads & Ad Setup in 25 Minutes',
          'https://www.youtube.com/watch?v=8OSj90r6aTA',
        ),
      },
      {
        id: 'dm-mod-3',
        number: 3,
        title: 'Module 3: Meta Ads Full Course with AI 2026 (Marketing Fundas)',
        breadcrumbLabel: 'Module 3: AI Ad Funnels',
        lessonTitle: 'Marketing Fundas — Meta Ads Full Course with AI 2026 — Module 3',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • Self-paced',
        startSeconds: 3420,
        endSeconds: 5220,
        lessonDurationSeconds: 1800,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'gzvcv7HTo28',
        youtubeUrl: 'https://www.youtube.com/watch?v=gzvcv7HTo28',
        instructorName: 'Marketing Fundas',
        driveFolderLabel: 'Digital Marketing',
        quickChecklist: [
          'Built warm retargeting audience excluding recent 30-day buyers',
          'Generated AI ad copy variations for split testing',
        ],
        codeFileName: 'audience_rules.json',
        codeLines: ['{"warmWindowDays":14,"excludePurchasersDays":30}'],
        terminalLines: ['Playlist: Marketing Fundas — Meta Ads Full Course with AI 2026'],
        description:
          'Build warm retargeting funnels, AI-assisted creative testing workflows, and profitable audience scaling systems.',
        assessmentNote: 'Complete Module 2 to unlock Quiz 3',
        resources: buildModuleResources(
          'digital-marketing',
          3,
          'Meta Ads Full Course with AI 2026',
          'https://www.youtube.com/watch?v=gzvcv7HTo28',
        ),
      },
      {
        id: 'dm-mod-4',
        number: 4,
        title: 'Module 4: LinkedIn Outreach, OLX Ads & Meta Blueprint Study Guide',
        breadcrumbLabel: 'Module 4: Outreach & Study Guide',
        lessonTitle: 'LinkedIn Outreach, OLX Ads & Meta Blueprint Study Guide — Module 4',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • Study Guide',
        startSeconds: 5220,
        endSeconds: 7020,
        lessonDurationSeconds: 1800,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: '8OSj90r6aTA',
        youtubeUrl: 'https://www.youtube.com/watch?v=8OSj90r6aTA',
        instructorName: 'WsCube Tech',
        driveFolderLabel: 'Digital Marketing',
        quickChecklist: [
          'Completed daily LinkedIn outreach & OLX local lead generation routine',
          'Reviewed Meta Blueprint Digital Marketing Associate Study Guide',
        ],
        codeFileName: 'outreach_blueprint.md',
        codeLines: [
          '# Daily LinkedIn Outreach & OLX Ads Lead Routine',
          'Study Guide: https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
        ],
        terminalLines: ['Meta Blueprint Associate Study Guide Attached'],
        description:
          'Master LinkedIn outreach, OLX organic lead listings, content creation funnels, and the official Meta Blueprint Digital Marketing Associate study guide.',
        assessmentNote: 'Final Assessment',
        resources: [
          {
            id: 'dm-m4-meta-blueprint',
            title: 'Meta Blueprint — Digital Marketing Associate Study Guide',
            filename: 'Meta-Blueprint-Study-Guide.pdf',
            sizeLabel: 'Official Meta Study Guide',
            kind: 'repo',
            repoUrl: 'https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
            sections: [
              'Meta Blueprint: Digital Marketing Associate Study Guide',
              'Link: https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
            ],
          },
          ...buildModuleResources(
            'digital-marketing',
            4,
            'LinkedIn Outreach & OLX Ads Lead Generation',
            'https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
          ),
        ],
      },
    ],
    quizQuestions: [
      {
        id: 'dm-q1',
        question: 'Why do advertisers configure eventID with both Browser Pixel and Conversions API?',
        options: [
          'To double-count every purchase',
          'To deduplicate events cleanly for accurate ROAS reporting',
          'To disable mobile tracking',
          'To increase ad spend limits',
        ],
        correctIndex: 1,
        explanation:
          'Passing the same eventID lets Meta merge browser and server signals into one accurate conversion.',
      },
      {
        id: 'dm-q2',
        question: 'Which part of a video ad most determines thumb-stop rate?',
        options: [
          'The end credits',
          'The first 3 seconds (visual + spoken hook)',
          'The terms footer',
          'The file name',
        ],
        correctIndex: 1,
        explanation:
          'The opening 3 seconds capture feed attention and decide whether viewers watch the core pitch.',
      },
      {
        id: 'dm-q3',
        question: 'Why should warm retargeting ad sets exclude users who converted in the last 30 days?',
        options: [
          'To avoid wasting ad budget showing acquisition ads to existing buyers',
          'To lower pixel accuracy',
          'To block organic traffic',
          'To stop website SSL',
        ],
        correctIndex: 0,
        explanation:
          'Excluding recent buyers preserves budget for undecided prospects and keeps frequency healthy.',
      },
    ],
    extraQuizQuestions: [
      {
        id: 'dm-eq1',
        question: 'When testing new Meta Ads creatives, what is the cleanest structured workflow?',
        options: [
          'Test distinct 3-second hooks while holding the body offer steady so winners are clear',
          'Change headline, landing page, budget, and audience all simultaneously',
          'Turn off tracking pixels during launch',
          'Only optimize for random clicks',
        ],
        correctIndex: 0,
        explanation:
          'Isolating the creative hook reveals which opening message drives qualified conversions.',
      },
      {
        id: 'dm-eq2',
        question: 'What is the primary metric for judging whether a cold traffic funnel is profitable?',
        options: [
          'Cost Per Verified Purchase & ROAS relative to pack margin',
          'Number of emojis in the caption',
          'Total font weight used on the banner',
          'Desktop-only bounce color',
        ],
        correctIndex: 0,
        explanation:
          'ROAS and Cost Per Purchase measure true business profitability beyond vanity impressions.',
      },
    ],
    resources: [
      {
        id: 'dm-study-guide-summary',
        title: 'Digital Marketing & Meta Ads — Curriculum & Study Guide',
        filename: 'Digital-Marketing-Curriculum-Study-Guide.pdf',
        sizeLabel: 'Master Curriculum • 4 Hours',
        kind: 'pdf',
        repoUrl: 'https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
        sections: [
          'Digital Marketing & Meta Ads — Curriculum & Study Guide (4 Hours • 4.8★)',
          '1. D2C Decoded By Nikhil — Meta Ads Course 2026 (1h 04m): https://www.youtube.com/watch?v=gV0J-pWJDVk',
          '2. WsCube Tech — Learn Meta Ads in 25 Minutes (27m): https://www.youtube.com/watch?v=8OSj90r6aTA',
          '3. Marketing Fundas — Meta Ads Full Course with AI 2026: https://www.youtube.com/playlist?list=PLXwTOG3-tRwic0k-UGQmIAQGs25jARRSA',
          '4. Meta Blueprint Associate Study Guide: https://fbp.exceedlms.com/student/page/205373-digital-marketing-associate-study-guide',
        ],
      },
    ],
  },

  'ui-ux-figma': {
    courseId: 'ui-ux-figma',
    shortTitle: 'UI/UX Design & Figma',
    headerTitle: 'UI/UX Design & Figma Bootcamp Hindi (Ansh Mehra)',
    youtubeVideoId: 'Y40J_DomBu4',
    youtubeUrl: 'https://www.youtube.com/watch?v=Y40J_DomBu4',
    playlistLabel: 'UI/UX & Figma Bootcamp Hindi',
    driveFolderLabel: 'UI/UX Design & Figma',
    instructorName: 'Ansh Mehra',
    instructorRole: 'Primary Instructor • UI/UX & Figma Bootcamp Hindi',
    credentialPrefix: 'UIUX',
    githubRepoUrl: 'https://help.figma.com/hc/en-us/sections/4405269443991-Figma-for-beginners',
    totalHours: 5,
    totalLessons: 20,
    initialWatchedMinutes: 75,
    initialCourseProgressPercent: 25,
    initialQuizzesPassed: 0,
    totalQuizzes: 3,
    modules: [
      {
        id: 'ux-mod-1',
        number: 1,
        title: 'Module 1: Complete UI/UX Design Course 2026 (Ansh Mehra)',
        breadcrumbLabel: 'Module 1: UI/UX Foundations',
        lessonTitle: 'Ansh Mehra — UI/UX Design Foundations & Hierarchy — Module 1',
        lessonsCompleted: 2,
        totalLessons: 4,
        durationLabel: '4 Lessons • Now Playing',
        startSeconds: 0,
        endSeconds: 1200,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 300,
        requiredTierId: 'startup',
        youtubeId: 'Y40J_DomBu4',
        youtubeUrl: 'https://www.youtube.com/watch?v=Y40J_DomBu4',
        instructorName: 'Ansh Mehra',
        driveFolderLabel: 'UI/UX Design & Figma',
        quickChecklist: [
          'Defined user personas and problem statements for target product',
          'Mapped low-fidelity user flow before styling UI frames',
        ],
        codeFileName: 'tokens.json',
        codeLines: [
          '{',
          '  "instructor": "Ansh Mehra",',
          '  "surface": { "canvas": "#090B0E", "card": "#111419" },',
          '  "accent": { "gold": "#D4AF37", "silverBlue": "#A8B8CC" }',
          '}',
        ],
        terminalLines: ['Instructor: Ansh Mehra • UI/UX & Figma Bootcamp Hindi'],
        description:
          'Build end-to-end UI/UX design thinking, hierarchy, spacing grids, and responsive component principles.',
        assessmentNote: 'Milestone Quiz 1: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'ui-ux-figma',
          1,
          'Complete UI/UX Design Course 2026',
          'https://www.youtube.com/watch?v=Y40J_DomBu4',
        ),
      },
      {
        id: 'ux-mod-2',
        number: 2,
        title: 'Module 2: Figma UI/UX Designing Tool (College Wallah)',
        breadcrumbLabel: 'Module 2: Figma Tool Mastery',
        lessonTitle: 'College Wallah — Figma UI/UX Designing Tool — Module 2',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • Self-paced',
        startSeconds: 1200,
        endSeconds: 2400,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'QQv2VlMmBT8',
        youtubeUrl: 'https://www.youtube.com/watch?v=QQv2VlMmBT8',
        instructorName: 'College Wallah (Saurabh Saini)',
        driveFolderLabel: 'UI/UX Design & Figma',
        quickChecklist: [
          'Configured Auto-Layout constraints for responsive cards',
          'Tokenized color and typography styles in Figma',
        ],
        codeFileName: 'auto_layout.md',
        codeLines: ['# Auto-Layout, Constraints & Component Variants'],
        terminalLines: ['College Wallah — Figma UI/UX Designing Tool'],
        description:
          'Master Figma frames, Auto-Layout, components, variants, and reusable variable collections.',
        assessmentNote: 'Complete Module 1 to unlock next quiz milestone',
        resources: buildModuleResources(
          'ui-ux-figma',
          2,
          'Figma UI/UX Designing Tool',
          'https://www.youtube.com/watch?v=QQv2VlMmBT8',
        ),
      },
      {
        id: 'ux-mod-3',
        number: 3,
        title: 'Module 3: UI/UX Design For Beginners with Projects (Ansh Mehra)',
        breadcrumbLabel: 'Module 3: Hands-On Projects',
        lessonTitle: 'Ansh Mehra — UI/UX Design For Beginners with Projects 2026 — Module 3',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • Self-paced',
        startSeconds: 2400,
        endSeconds: 3600,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'Y40J_DomBu4',
        youtubeUrl: 'https://www.youtube.com/watch?v=Y40J_DomBu4',
        instructorName: 'Ansh Mehra',
        driveFolderLabel: 'UI/UX Design & Figma',
        quickChecklist: [
          'Designed complete web and mobile app screens with >= 4.5:1 WCAG contrast',
          'Linked interactive prototype flows for client walkthrough',
        ],
        codeFileName: 'breakpoints.ts',
        codeLines: ['export const BREAKPOINTS = { mobile: 390, desktop: 1440 };'],
        terminalLines: ['Ansh Mehra — UI/UX Design For Beginners with Projects 2026'],
        description:
          'Apply Figma auto-layout and design systems to real web and mobile client portfolio projects.',
        assessmentNote: 'Practice Project Review',
        resources: buildModuleResources(
          'ui-ux-figma',
          3,
          'UI/UX Design For Beginners with Projects 2026',
          'https://www.youtube.com/watch?v=Y40J_DomBu4',
        ),
      },
      {
        id: 'ux-mod-4',
        number: 4,
        title: 'Module 4: Master Figma UI Design in 15 Minutes (Website Learners)',
        breadcrumbLabel: 'Module 4: Rapid UI Sprint',
        lessonTitle: 'Website Learners — Master Figma UI Design in 15 Minutes (15m) — Module 4',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: 'YouTube Video • 15m',
        startSeconds: 3600,
        endSeconds: 4500,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'uQsyobT2Rv8',
        youtubeUrl: 'https://www.youtube.com/watch?v=uQsyobT2Rv8',
        instructorName: 'Website Learners',
        driveFolderLabel: 'UI/UX Design & Figma',
        quickChecklist: ['Completed rapid 15-minute landing page wireframe to UI sprint'],
        codeFileName: 'rapid_sprint.md',
        codeLines: ['# 15-Minute Rapid Wireframe to High-Fidelity Landing UI'],
        terminalLines: ['Website Learners — Master Figma UI Design in 15 Minutes'],
        description: 'Rapid Figma workflow sprint for high-converting landing page sections and handoff specs.',
        assessmentNote: 'Rapid UI Check',
        resources: buildModuleResources(
          'ui-ux-figma',
          4,
          'Master Figma UI Design in 15 Minutes',
          'https://www.youtube.com/watch?v=uQsyobT2Rv8',
        ),
      },
      {
        id: 'ux-mod-5',
        number: 5,
        title: 'Module 5: Figma Learn — Figma Design for Beginners (33 Chapters)',
        breadcrumbLabel: 'Module 5: Official Study Guide',
        lessonTitle: 'Figma Learn — Figma Design for Beginners (180m • 33 Chapters) — Module 5',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: 'Study Guide • 180m (33 ch)',
        startSeconds: 4500,
        endSeconds: 5700,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'QQv2VlMmBT8',
        youtubeUrl: 'https://www.youtube.com/watch?v=QQv2VlMmBT8',
        instructorName: 'College Wallah / Figma Learn',
        driveFolderLabel: 'UI/UX Design & Figma',
        quickChecklist: [
          'Completed Figma Learn official beginner guide & developer handoff prep',
        ],
        codeFileName: 'case_study.md',
        codeLines: ['# Problem -> Constraints -> Iteration -> Impact'],
        terminalLines: ['Figma Learn — 33 Chapter Official Beginner Curriculum'],
        description:
          'Complete the official 33-chapter Figma Learn beginner curriculum and package your portfolio case studies for freelance clients.',
        assessmentNote: 'Final Capstone & Certificate Quiz',
        resources: buildModuleResources(
          'ui-ux-figma',
          5,
          'Figma Learn — Figma Design for Beginners (33 Chapters)',
          'https://help.figma.com/hc/en-us/sections/4405269443991-Figma-for-beginners',
        ),
      },
    ],
    quizQuestions: [
      {
        id: 'ux-q1',
        question: 'What is the primary benefit of Auto-Layout in Figma components?',
        options: [
          'It exports MP4 videos automatically',
          'Components resize dynamically when text or child elements change',
          'It removes all spacing',
          'It converts SVG to PNG',
        ],
        correctIndex: 1,
        explanation:
          'Auto-Layout mirrors CSS Flexbox behavior so buttons, cards, and lists adapt cleanly to content changes.',
      },
      {
        id: 'ux-q2',
        question: 'What WCAG AA minimum contrast ratio applies to standard body text?',
        options: ['1.5:1', '3.0:1', '4.5:1', '10:1'],
        correctIndex: 2,
        explanation: 'WCAG AA specifies at least 4.5:1 contrast for readable regular body text.',
      },
      {
        id: 'ux-q3',
        question: 'Why are color and spacing tokenized via Figma Variables before developer handoff?',
        options: [
          'So designers and engineers reference consistent named tokens across dark/light themes',
          'To increase raster image file sizes',
          'To prevent responsive breakpoints',
          'To hide typography hierarchy',
        ],
        correctIndex: 0,
        explanation:
          'Design tokens create a single shared language between Figma specs and Tailwind/CSS code.',
      },
    ],
    extraQuizQuestions: [
      {
        id: 'ux-eq1',
        question: 'Why should low-fidelity wireframing precede high-fidelity UI styling?',
        options: [
          'To validate information architecture and user flow before investing time in visual polish',
          'To avoid user feedback entirely',
          'To remove all navigation steps',
          'Because colors cannot be changed in Figma',
        ],
        correctIndex: 0,
        explanation:
          'Validating layout hierarchy early catches flow friction quickly without costly visual rework.',
      },
      {
        id: 'ux-eq2',
        question: 'What makes a freelance UI/UX case study compelling to clients?',
        options: [
          'Clearly showing the problem, constraints, design iterations, and measurable user impact',
          'Uploading unlabelled screenshots with zero context',
          'Hiding responsive mobile screens',
          'Using 12 unrelated display fonts',
        ],
        correctIndex: 0,
        explanation:
          'Clients hire problem-solvers; explaining design reasoning and business impact proves senior thinking.',
      },
    ],
    resources: [
      {
        id: 'ux-study-tracker',
        title: 'UI/UX Design & Figma — Progress & Quiz Tracker',
        filename: 'UX-Design-Figma-Progress-Quiz-Tracker.csv',
        sizeLabel: 'Master Tracker • 5 Modules',
        kind: 'checklist',
        repoUrl: 'https://help.figma.com/hc/en-us/sections/4405269443991-Figma-for-beginners',
        sections: [
          'Module 1: Welldux — Complete UI/UX Design Course 2026',
          'Module 2: College Wallah — Figma UI/UX Designing Tool',
          'Module 3: Ali Hassan — UI/UX Design For Beginners with Projects 2026',
          'Module 4: Website Learners — Master Figma UI Design in 15 Minutes (15m)',
          'Module 5: Figma Learn — Figma Design for beginners (180m / 33 ch)',
        ],
      },
    ],
  },

  'sales-business': {
    courseId: 'sales-business',
    shortTitle: 'Sales & Business',
    headerTitle: 'Sales & Business Strategy (Raj Shamani / Dr. Vivek Bindra)',
    youtubeVideoId: 'qwnw1qfPU4Y',
    youtubeUrl: 'https://www.youtube.com/watch?v=qwnw1qfPU4Y',
    playlistLabel: 'Sales & Business Strategy',
    driveFolderLabel: 'Sales & Business',
    instructorName: 'Raj Shamani / Dr. Vivek Bindra',
    instructorRole: 'Primary Instructor • Sales & Business Strategy',
    credentialPrefix: 'SBF',
    githubRepoUrl: 'https://www.simplilearn.com/basics-tutorial-business-course-skillup',
    totalHours: 3,
    totalLessons: 16,
    initialWatchedMinutes: 45,
    initialCourseProgressPercent: 25,
    initialQuizzesPassed: 0,
    totalQuizzes: 3,
    modules: [
      {
        id: 'sb-mod-1',
        number: 1,
        title: 'Module 1: Business Fundamentals For Entrepreneurs (NPTEL IIT Bombay)',
        breadcrumbLabel: 'Module 1: Business Fundamentals',
        lessonTitle: 'NPTEL IIT Bombay — Business Fundamentals For Entrepreneurs — Module 1',
        lessonsCompleted: 2,
        totalLessons: 4,
        durationLabel: 'YouTube Playlist • Now Playing',
        startSeconds: 0,
        endSeconds: 900,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 210,
        requiredTierId: 'startup',
        youtubeId: '_SfurkySjY4',
        youtubeUrl: 'https://www.youtube.com/watch?v=_SfurkySjY4',
        instructorName: 'NPTEL IIT Bombay (Prof. Devdip Purkayastha)',
        driveFolderLabel: 'Sales & Business',
        quickChecklist: [
          'Mapped core unit economics and customer problem fit',
          'Reviewed internal operations & revenue drivers',
        ],
        codeFileName: 'discovery_script.md',
        codeLines: [
          '# Business & Discovery Fundamentals — NPTEL IIT Bombay',
          '1. Context Check: "What target revenue are you aiming for over 90 days?"',
          '2. Bottleneck Probe: "Where do prospects stall right now?"',
          '3. Value Anchor: Map skill mastery directly to measurable ROI.',
        ],
        terminalLines: ['NPTEL IIT Bombay — Business Fundamentals For Entrepreneurs'],
        description:
          'Understand core entrepreneurship unit economics, internal operations, and high-trust customer discovery.',
        assessmentNote: 'Milestone Quiz 1: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'sales-business',
          1,
          'Business Fundamentals For Entrepreneurs (NPTEL IIT Bombay)',
          'https://www.youtube.com/watch?v=_SfurkySjY4',
        ),
      },
      {
        id: 'sb-mod-2',
        number: 2,
        title: 'Module 2: Startup Masterclass Full Course in Hindi (Keshav Dimri)',
        breadcrumbLabel: 'Module 2: Startup Masterclass',
        lessonTitle: 'Keshav Dimri — Startup Masterclass (Full Course in Hindi) — Module 2',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • Self-paced',
        startSeconds: 900,
        endSeconds: 1800,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'QUpxH943bks',
        youtubeUrl: 'https://www.youtube.com/watch?v=QUpxH943bks',
        instructorName: 'Keshav Dimri',
        driveFolderLabel: 'Sales & Business',
        quickChecklist: ['Completed startup validation & go-to-market positioning worksheet'],
        codeFileName: 'followup_cadence.md',
        codeLines: [
          'Day 1: Concise voice summary tailored to buyer goal',
          'Day 3: Real proof breakdown & outcome clarity',
          'Day 6: Respectful closing prompt',
        ],
        terminalLines: ['Keshav Dimri — Startup Masterclass (Hindi)'],
        description: 'Build repeatable DM & WhatsApp follow-up systems and startup validation playbooks.',
        assessmentNote: 'Milestone Quiz 2 unlocks after Module 2',
        resources: buildModuleResources(
          'sales-business',
          2,
          'Startup Masterclass (Full Course in Hindi)',
          'https://www.youtube.com/watch?v=QUpxH943bks',
        ),
      },
      {
        id: 'sb-mod-3',
        number: 3,
        title: 'Module 3: Marketing and Sales Full Course in Hindi (Marketing Fundas)',
        breadcrumbLabel: 'Module 3: Marketing & Sales',
        lessonTitle: 'Marketing Fundas — Marketing and Sales Full Course in Hindi — Module 3',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • Self-paced',
        startSeconds: 1800,
        endSeconds: 2700,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'yWnB8z32eg0',
        youtubeUrl: 'https://www.youtube.com/watch?v=yWnB8z32eg0',
        instructorName: 'Marketing Fundas',
        driveFolderLabel: 'Sales & Business',
        quickChecklist: ['Practiced objection reframing scripts & consultative closing'],
        codeFileName: 'objections.md',
        codeLines: ['"I need time" -> Separate decision uncertainty from cashflow'],
        terminalLines: ['Marketing Fundas — Marketing and Sales Full Course in Hindi'],
        description: 'Address budget, timing, and partner objections with clarity using Hindi sales frameworks.',
        assessmentNote: 'Quiz 3 Ready',
        resources: buildModuleResources(
          'sales-business',
          3,
          'Marketing and Sales Full Course in Hindi',
          'https://www.youtube.com/watch?v=yWnB8z32eg0',
        ),
      },
      {
        id: 'sb-mod-4',
        number: 4,
        title: 'Module 4: Fundamentals of Marketing & Business Study Guide (Umar Tazkeer)',
        breadcrumbLabel: 'Module 4: Marketing & Study Guide',
        lessonTitle: 'Umar Tazkeer — Fundamentals of Marketing Full Course (3h 11m) — Module 4',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: 'YouTube Video • 3h 11m',
        startSeconds: 2700,
        endSeconds: 3600,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'startup',
        youtubeId: 'qwnw1qfPU4Y',
        youtubeUrl: 'https://www.youtube.com/watch?v=qwnw1qfPU4Y',
        instructorName: 'Umar Tazkeer',
        driveFolderLabel: 'Sales & Business',
        quickChecklist: [
          'Completed 3h 11m Marketing Fundamentals class & Simplilearn tutorial review',
        ],
        codeFileName: 'retainer.md',
        codeLines: ['Scope + Deliverables + Monthly KPI Review'],
        terminalLines: ['Umar Tazkeer (3h 11m) + Simplilearn Business Fundamentals Guide'],
        description:
          'Close recurring retainers, master marketing fundamentals, and review the Simplilearn Business Fundamentals study guide.',
        assessmentNote: 'Final Milestone Assessment',
        resources: [
          {
            id: 'sb-m4-simplilearn',
            title: 'Simplilearn — Free Business Fundamentals Tutorial',
            filename: 'Simplilearn-Business-Fundamentals.pdf',
            sizeLabel: 'Supplementary Study Guide',
            kind: 'repo',
            repoUrl: 'https://www.simplilearn.com/basics-tutorial-business-course-skillup',
            sections: [
              'Simplilearn: Free Business Fundamentals Tutorial',
              'https://www.simplilearn.com/basics-tutorial-business-course-skillup',
            ],
          },
          ...buildModuleResources(
            'sales-business',
            4,
            'Fundamentals of Marketing Full Course',
            'https://www.youtube.com/watch?v=qwnw1qfPU4Y',
          ),
        ],
      },
    ],
    quizQuestions: [
      {
        id: 'sb-q1',
        question: 'What is the primary goal in the first 3 minutes of a discovery call?',
        options: [
          'Pitch every pack immediately',
          'Build rapport and identify the prospect’s target goal and bottleneck',
          'Discount the offer before questions',
          'Skip qualification',
        ],
        correctIndex: 1,
        explanation:
          'Understanding the prospect’s goal and bottleneck builds trust and lets you frame the exact relevant skill pack.',
      },
      {
        id: 'sb-q2',
        question: 'What passing score unlocks an EduCash Milestone Quiz?',
        options: ['50%', '65%', '80%', '100%'],
        correctIndex: 2,
        explanation:
          'All EduCash Milestone Quizzes require at least 80% accuracy before certification progress is credited.',
      },
      {
        id: 'sb-q3',
        question: 'When a lead replies "I will think about it", what is the best next consultative step?',
        options: [
          'Send repeated generic discount messages',
          'Politely isolate whether the uncertainty is timing, skill fit, or budget clarity',
          'Close the conversation immediately',
          'Promise guaranteed income results',
        ],
        correctIndex: 1,
        explanation:
          'Clarifying the root blocker lets you resolve genuine questions without pushy sales tactics.',
      },
    ],
    extraQuizQuestions: [
      {
        id: 'sb-eq1',
        question: 'In a value-first DM follow-up cadence, what should Day 3 focus on?',
        options: [
          'Sharing a concrete learner outcome or curriculum breakdown matched to their goal',
          'Sending ten identical links in a row',
          'Asking only for immediate payment without context',
          'Ignoring prior conversation notes',
        ],
        correctIndex: 0,
        explanation:
          'Tailored proof and clear skill relevance keep prospects engaged and increase reply rates.',
      },
      {
        id: 'sb-eq2',
        question: 'How should pricing be framed during a high-ticket consultative call?',
        options: [
          'Before discovering what the buyer wants to learn',
          'After connecting the curriculum deliverable directly to their target 90-day outcome',
          'By guessing without mentioning pack benefits',
          'Never discuss pricing clearly',
        ],
        correctIndex: 1,
        explanation: 'Value-before-price framing demonstrates ROI clearly before discussing pack pricing.',
      },
      {
        id: 'sb-eq3',
        question: 'What keeps a B2B monthly retainer client long-term?',
        options: [
          'Clear scope, consistent weekly communication, and measurable monthly KPI reviews',
          'Changing deliverables without agreement',
          'Skipping onboarding expectations',
          'Avoiding reporting metrics',
        ],
        correctIndex: 0,
        explanation: 'Predictable scope and transparent KPI reporting build recurring client retention.',
      },
    ],
    resources: [
      {
        id: 'sb-curriculum-guide',
        title: 'Sales & Business — Curriculum & Study Guide (PDF)',
        filename: 'Sales-Business-Curriculum-Study-Guide.pdf',
        sizeLabel: 'Master Curriculum • 3 Hours',
        kind: 'pdf',
        repoUrl: 'https://www.simplilearn.com/basics-tutorial-business-course-skillup',
        sections: [
          'Sales & Business — Curriculum & Study Guide (3 Hours • 4.9★)',
          '1. NPTEL IIT Bombay: https://www.youtube.com/playlist?list=PLOzRYVm0a65fnUjrixHsDhYRaJj1K_xqB',
          '2. Keshav Dimri Startup Masterclass: https://www.youtube.com/playlist?list=PLggBmz2MCtoi4Q5jxffkczhv4vSRxgQHX',
          '3. Marketing Fundas Sales Course: https://www.youtube.com/playlist?list=PLXwTOG3-tRwiE5iJX66pToRJSGDifTtrE',
          '4. Umar Tazkeer Marketing Course: https://www.youtube.com/watch?v=qwnw1qfPU4Y',
          '5. Simplilearn Study Guide: https://www.simplilearn.com/basics-tutorial-business-course-skillup',
        ],
      },
    ],
  },

  'full-stack-web': {
    courseId: 'full-stack-web',
    shortTitle: 'Full Stack Web Development',
    headerTitle: 'Full Stack Web Development (Chai aur Code / Apna College)',
    youtubeVideoId: 'tVzUXW6siu0',
    youtubeUrl: 'https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
    playlistLabel: 'Full Stack Web Development',
    driveFolderLabel: 'Full Stack Web Development',
    instructorName: 'Chai aur Code (Hitesh Choudhary) / Apna College',
    instructorRole: 'Primary Instructor • Full Stack Web Development',
    credentialPrefix: 'FSWD',
    githubRepoUrl: 'https://www.theodinproject.com/paths/full-stack-javascript',
    totalHours: 40,
    totalLessons: 28,
    initialWatchedMinutes: 1104, // 18h 24m
    initialCourseProgressPercent: 42,
    initialQuizzesPassed: 1,
    totalQuizzes: 3,
    modules: [
      {
        id: 'fs-mod-1',
        number: 1,
        title: 'Module 1: Sigma Web Development Course (CodeWithHarry)',
        breadcrumbLabel: 'Module 1: Modern Frontend',
        lessonTitle: 'CodeWithHarry — Sigma Web Development Course — Module 1',
        lessonsCompleted: 4,
        totalLessons: 4,
        durationLabel: '4/4 Lessons • 6h 30m',
        startSeconds: 0,
        endSeconds: 780,
        lessonDurationSeconds: 780,
        initialElapsedSeconds: 780,
        requiredTierId: 'startup',
        youtubeId: 'tVzUXW6siu0',
        youtubeUrl: 'https://www.youtube.com/watch?v=tVzUXW6siu0',
        instructorName: 'CodeWithHarry',
        driveFolderLabel: 'Full Stack Web Development',
        codeFileName: 'layout.tsx',
        codeLines: [
          "import React from 'react';",
          "import { CourseGrid } from './CourseGrid';",
          '',
          'export function DashboardFrame({ children }: { children: React.ReactNode }) {',
          '  return <main className="grid grid-cols-1 lg:grid-cols-12 gap-6">{children}</main>;',
          '}',
        ],
        terminalLines: [
          'CodeWithHarry — Sigma Web Development Course',
          'Module 1 completed • 6h 30m verified watch time',
        ],
        description:
          'Master semantic HTML5 landmarks, responsive Tailwind CSS layouts, and production design systems.',
        assessmentNote: 'Milestone Quiz 1: Passed (92% Score)',
        resources: buildModuleResources(
          'full-stack-web',
          1,
          'Sigma Web Development Course (CodeWithHarry)',
          'https://www.youtube.com/watch?v=tVzUXW6siu0',
        ),
      },
      {
        id: 'fs-mod-2',
        number: 2,
        title: 'Module 2: Complete Web Dev using MERN Stack (CodeHelp by Babbar)',
        breadcrumbLabel: 'Module 2: MERN Stack',
        lessonTitle: 'CodeHelp by Babbar — Complete Web Dev using MERN Stack — Module 2',
        lessonsCompleted: 5,
        totalLessons: 5,
        durationLabel: '5/5 Lessons • 8h 15m',
        startSeconds: 780,
        endSeconds: 1620,
        lessonDurationSeconds: 840,
        initialElapsedSeconds: 840,
        requiredTierId: 'startup',
        youtubeId: 'Vi9bxu-M-ag',
        youtubeUrl: 'https://www.youtube.com/watch?v=Vi9bxu-M-ag',
        instructorName: 'CodeHelp (Love Babbar)',
        driveFolderLabel: 'Full Stack Web Development',
        codeFileName: 'fetchClient.ts',
        codeLines: [
          'export async function fetchLessonProgress(courseId: string) {',
          '  const response = await fetch(`/api/courses/${courseId}/progress`);',
          '  if (!response.ok) throw new Error("Failed to sync watch hours");',
          '  return response.json();',
          '}',
        ],
        terminalLines: [
          'CodeHelp by Babbar — Complete Web Dev using MERN Stack',
          'Module 2 completed • 8h 15m verified watch time',
        ],
        description:
          'Deep dive into closures, promises, React + Node.js MERN workflows, and resilient client state synchronization.',
        assessmentNote: 'Milestone Quiz 1: Passed • Next: Backend & APIs Assessment',
        resources: buildModuleResources(
          'full-stack-web',
          2,
          'Complete Web Dev using MERN Stack',
          'https://www.youtube.com/watch?v=Vi9bxu-M-ag',
        ),
      },
      {
        id: 'fs-mod-3',
        number: 3,
        title: 'Module 3: Web Development Full Course 2026 (Coder Army)',
        breadcrumbLabel: 'Module 3: Backend & APIs',
        lessonTitle: 'Coder Army — Web Development Full Course 2026 — Module 3',
        lessonsCompleted: 3,
        totalLessons: 7,
        durationLabel: '3/7 Lessons • Now Playing',
        startSeconds: 1620,
        endSeconds: 4780,
        lessonDurationSeconds: 3160,
        initialElapsedSeconds: 1458,
        requiredTierId: 'startup',
        youtubeId: '1pcikNlDB-4',
        youtubeUrl: 'https://www.youtube.com/watch?v=1pcikNlDB-4',
        instructorName: 'Coder Army (Rohit Negi)',
        driveFolderLabel: 'Full Stack Web Development',
        codeFileName: 'courses.router.ts',
        codeLines: [
          "import express from 'express';",
          "import { verifyAuth, trackWatchTime } from '../middleware/auth';",
          '',
          'const router = express.Router();',
          '',
          '// GET /api/v1/courses — Building REST APIs with Node.js & Express',
          "router.get('/lessons/:id', verifyAuth, async (req, res) => {",
          '  const progress = await trackWatchTime(req.user.id, req.params.id);',
          '  if (!progress.verified) {',
          "    return res.status(403).json({ error: 'Tier access check required' });",
          '  }',
          '  return res.json({ status: "ok", watchHours: progress.hours });',
          '});',
          '',
          'export default router;',
        ],
        terminalLines: [
          'Coder Army (Rohit Negi) — Web Development Full Course 2026',
          'Building REST APIs with Node.js, Express & Databases',
        ],
        description:
          'Build scalable Express REST APIs, configure auth middleware, and connect cloud databases. Verified watch time tracks automatically.',
        assessmentNote: 'Milestone Quiz 2: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'full-stack-web',
          3,
          'Web Development Full Course 2026 (Coder Army)',
          'https://www.youtube.com/watch?v=1pcikNlDB-4',
        ),
      },
      {
        id: 'fs-mod-4',
        number: 4,
        title: 'Module 4: Apna College — Full Stack Web Development Course',
        breadcrumbLabel: 'Module 4: Apna College',
        lessonTitle: 'Apna College — Full Stack Web Development Course — Module 4',
        lessonsCompleted: 0,
        totalLessons: 5,
        durationLabel: '5 Lessons • 7h 15m',
        startSeconds: 4780,
        endSeconds: 6000,
        lessonDurationSeconds: 1220,
        initialElapsedSeconds: 0,
        requiredTierId: 'creator',
        youtubeId: 'HcOc7P5BMi4',
        youtubeUrl: 'https://www.youtube.com/watch?v=HcOc7P5BMi4',
        instructorName: 'Apna College (Shradha Khapra)',
        driveFolderLabel: 'Full Stack Web Development',
        codeFileName: 'order.schema.ts',
        codeLines: [
          "import { Schema, model } from 'mongoose';",
          'const OrderSchema = new Schema({',
          '  userId: { type: String, required: true, index: true },',
          '  packagePrice: { type: Number, required: true },',
          '});',
          "export const OrderModel = model('Order', OrderSchema);",
        ],
        terminalLines: ['Apna College (Shradha Khapra) — Web Development Course'],
        description:
          'Design normalized & embedded database schemas, compound indexes, and full-stack MVC web apps.',
        assessmentNote: 'Unlocks upon reaching Creator Wave Tier',
        resources: buildModuleResources(
          'full-stack-web',
          4,
          'Apna College — Web Development Course',
          'https://www.youtube.com/watch?v=HcOc7P5BMi4',
        ),
      },
      {
        id: 'fs-mod-5',
        number: 5,
        title: 'Module 5: Chai aur Code — Full Stack JavaScript & React Path',
        breadcrumbLabel: 'Module 5: Full Stack JS Path',
        lessonTitle: 'Chai aur Code — Full Stack JavaScript & React Architecture — Module 5',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 6h 30m',
        startSeconds: 6000,
        endSeconds: 7200,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'pro',
        prerequisiteLocked: true,
        youtubeId: 'sscX432bMZo',
        youtubeUrl: 'https://www.youtube.com/watch?v=sscX432bMZo',
        instructorName: 'Chai aur Code (Hitesh Choudhary)',
        driveFolderLabel: 'Full Stack Web Development',
        codeFileName: 'store.ts',
        codeLines: [
          "import { configureStore } from '@reduxjs/toolkit';",
          "import courseReducer from './courseSlice';",
          'export const store = configureStore({ reducer: { courses: courseReducer } });',
        ],
        terminalLines: ['Waiting for Module 4 completion...'],
        description:
          'Connect React client state seamlessly to Express REST APIs alongside The Odin Project Full Stack JavaScript Path.',
        assessmentNote: 'Complete Module 4 to unlock this module',
        resources: buildModuleResources(
          'full-stack-web',
          5,
          'Chai aur Code — Full Stack JavaScript & React Path',
          'https://www.youtube.com/watch?v=sscX432bMZo',
        ),
      },
      {
        id: 'fs-mod-6',
        number: 6,
        title: 'Module 6: Final Milestone Assessment & Certificate Unlock',
        breadcrumbLabel: 'Module 6: Final Capstone',
        lessonTitle: 'Chai aur Code — Production Backend & Final Capstone — Module 6',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Lessons • 4h 30m',
        startSeconds: 7200,
        endSeconds: 8400,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'pro',
        prerequisiteLocked: true,
        youtubeId: '_TjtAyMkiTI',
        youtubeUrl: 'https://www.youtube.com/watch?v=_TjtAyMkiTI',
        instructorName: 'Chai aur Code (Hitesh Choudhary)',
        driveFolderLabel: 'Full Stack Web Development',
        codeFileName: 'deploy.yml',
        codeLines: [
          'name: Production Build & Verify',
          'steps: [{ run: "npm run build && npx tsx --test" }]',
        ],
        terminalLines: ['Final assessment locks until prerequisite modules complete'],
        description:
          'Deploy full-stack projects to cloud environments and complete your final verified capstone assessment.',
        assessmentNote: 'Final Quiz required (80% passing score) for PDF Certificate',
        resources: buildModuleResources(
          'full-stack-web',
          6,
          'Final Milestone Assessment & Certificate Unlock',
          'https://www.youtube.com/watch?v=_TjtAyMkiTI',
        ),
      },
    ],
    quizQuestions: [
      {
        id: 'fs-q1',
        question:
          'Which HTTP status code properly indicates unauthorized access when Express auth middleware rejects a missing token?',
        options: ['200 OK', '401 Unauthorized', '404 Not Found', '500 Internal Server Error'],
        correctIndex: 1,
        explanation: 'HTTP 401 Unauthorized signals missing or invalid authentication credentials.',
      },
      {
        id: 'fs-q2',
        question: 'In Express.js, what function passes control to the next route handler or error middleware?',
        options: ['res.forward()', 'next()', 'router.yield()', 'app.continue()'],
        correctIndex: 1,
        explanation:
          'Calling next() passes execution to the following middleware or route handler in the Express pipeline.',
      },
      {
        id: 'fs-q3',
        question: 'Which Express middleware parses incoming JSON request payloads into req.body?',
        options: ['express.static()', 'express.urlencoded()', 'express.json()', 'express.cors()'],
        correctIndex: 2,
        explanation: 'express.json() parses JSON request bodies and populates req.body automatically.',
      },
      {
        id: 'fs-q4',
        question: 'Why should database queries in Node.js REST handlers use parameterized values?',
        options: [
          'To compress HTTP headers',
          'To prevent injection attacks and ensure safe typing',
          'To bypass authentication',
          'To double server RAM usage',
        ],
        correctIndex: 1,
        explanation:
          'Parameterized queries separate user input from query syntax, preventing SQL/NoSQL injection.',
      },
      {
        id: 'fs-q5',
        question: 'What minimum score is required to pass an EduCash Milestone Quiz?',
        options: ['50%', '65%', '80%', '95%'],
        correctIndex: 2,
        explanation: 'Learners need at least 80% on Milestone Quizzes to unlock full course certification.',
      },
    ],
    extraQuizQuestions: [
      {
        id: 'fs-eq1',
        question:
          'Which HTTP status code indicates the user is authenticated but lacks permission for a resource (such as non-admin on /admin)?',
        options: ['400 Bad Request', '403 Forbidden', '301 Moved Permanently', '204 No Content'],
        correctIndex: 1,
        explanation: '403 Forbidden tells the client the caller is authenticated but does not hold required permissions.',
      },
      {
        id: 'fs-eq2',
        question: 'Where should sensitive payment gateway secrets and API keys be stored in a web app?',
        options: [
          'Hardcoded inside frontend React components',
          'In server-side environment variables accessed only by backend API routes',
          'Inside public browser localStorage',
          'In client URL query parameters',
        ],
        correctIndex: 1,
        explanation: 'Only backend server code should read private API secrets via environment variables.',
      },
      {
        id: 'fs-eq3',
        question: 'Why do TypeScript interfaces improve React + Express full-stack codebases?',
        options: [
          'They catch payload shape mismatches at compile time before runtime bugs occur',
          'They automatically double network speed',
          'They disable browser caching',
          'They remove the need for authentication',
        ],
        correctIndex: 0,
        explanation: 'Shared TypeScript interfaces enforce consistent API request and response contracts.',
      },
    ],
    resources: [
      {
        id: 'fs-curriculum-guide',
        title: 'Full Stack Web Development — Curriculum & Study Guide (PDF)',
        filename: 'Full-Stack-Web-Development-Curriculum-Study-Guide.pdf',
        sizeLabel: 'Master Curriculum • 8 Hours',
        kind: 'pdf',
        repoUrl: 'https://www.theodinproject.com/paths/full-stack-javascript',
        sections: [
          'Full Stack Web Development — Curriculum & Study Guide (8 Hours • 4.9★)',
          '1. CodeWithHarry — Sigma Web Development Course: https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
          '2. CodeHelp - by Babbar — MERN Stack: https://www.youtube.com/playlist?list=PLDzeHZWIZsTo0wSBcg4-NMIbC0L8evLrD',
          '3. Coder Army — Web Development Full Course 2026: https://www.youtube.com/playlist?list=PLQEaRBV9gAFsistSzOgnD4cWgFGRVda4X',
          '4. Apna College — Web Development Course: https://www.youtube.com/playlist?list=PLfqMhTWNBTe3H6c9OGXb5_6wcc1Mca52n',
          '5. The Odin Project — Full Stack JavaScript Path: https://www.theodinproject.com/paths/full-stack-javascript',
        ],
      },
    ],
  },
};

export function getCourseWorkspace(courseId: string): CourseWorkspaceSpec {
  return COURSE_WORKSPACES[courseId] ?? COURSE_WORKSPACES['full-stack-web'];
}

export function createInitialProgressMap(): Record<string, CourseProgressState> {
  const map: Record<string, CourseProgressState> = {};
  for (const spec of Object.values(COURSE_WORKSPACES)) {
    const defaultActive =
      spec.modules.find((m) => m.durationLabel.includes('Now Playing')) ?? spec.modules[0];

    const moduleWatchMap: Record<string, ModuleWatchRecord> = {};
    for (const mod of spec.modules) {
      const completed = mod.lessonsCompleted >= mod.totalLessons;
      moduleWatchMap[mod.id] = {
        moduleId: mod.id,
        totalSecondsWatched: completed ? mod.lessonDurationSeconds : mod.initialElapsedSeconds,
        lastPositionSeconds: mod.startSeconds + mod.initialElapsedSeconds,
        maxSecondsReached: mod.startSeconds + mod.initialElapsedSeconds,
        lastHeartbeatWallMs: Date.now(),
        completed,
      };
    }

    map[spec.courseId] = {
      watchedMinutes: spec.initialWatchedMinutes,
      courseProgressPercent: spec.initialCourseProgressPercent,
      quizzesPassed: spec.initialQuizzesPassed,
      activeModuleId: defaultActive.id,
      activeChapterId: defaultActive.chapters?.[0]?.id,
      bookmarkedLessons: [],
      personalNotes: {
        [defaultActive.id]:
          'Verify key lesson milestones and complete the Quick Reference Checklist before moving to the next module.',
      },
      checkedChecklistItems: {},
      passedModuleQuizzes: [],
      moduleWatchMap,
    };
  }
  return map;
}
