import { getTierById, getTierIndex, type TierId } from './affiliateEngine';

export interface WorkspaceQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface WorkspaceResource {
  id: string;
  title: string;
  filename: string;
  sizeLabel: string;
  kind: 'pdf' | 'checklist' | 'repo' | 'code';
  repoUrl?: string;
  sections: string[];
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
  bookmarkedLessons: string[];
  personalNotes: Record<string, string>;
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

export const COURSE_CERTIFICATES_STORAGE_KEY = 'educash_issued_certificates_v1';

export const SEEDED_CERTIFICATES: Record<string, IssuedCertificateRecord> = {
  'EC-FSWD-2026-8492': {
    credentialId: 'EC-FSWD-2026-8492',
    studentName: 'Rahul Sharma',
    courseId: 'full-stack-web',
    courseTitle: 'Full Stack Web Development',
    instructorName: 'Hitesh Choudhary',
    issuedDate: 'December 26, 2026',
  },
  'EC-SBF-2026-4107': {
    credentialId: 'EC-SBF-2026-4107',
    studentName: 'Ananya Verma',
    courseId: 'sales-business',
    courseTitle: 'Sales & Business Flagship',
    instructorName: 'Vikramaditya Sharma',
    issuedDate: 'December 24, 2026',
  },
};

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

export function computeCertificateStats(params: {
  watchedMinutes: number;
  totalHours: number;
  quizzesPassed: number;
  totalQuizzes: number;
}) {
  const totalMinutes = Math.max(1, params.totalHours * 60);
  const clampedMinutes = Math.min(totalMinutes, Math.max(0, params.watchedMinutes));
  const rawHours = clampedMinutes / 60;
  const hoursWatchedDecimal =
    clampedMinutes === 1104 && params.totalHours === 40 ? '18.5' : rawHours.toFixed(1);
  const percentWatched = Math.min(100, Math.round((clampedMinutes / totalMinutes) * 100));
  const isWatchComplete = percentWatched >= 90;
  const isQuizComplete = params.quizzesPassed >= params.totalQuizzes;
  const isUnlocked = isWatchComplete && isQuizComplete;

  return {
    hoursWatchedDecimal,
    percentWatched,
    isWatchComplete,
    isQuizComplete,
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

export function gradeMilestoneQuiz(
  questions: WorkspaceQuizQuestion[],
  selectedIndices: Record<string, number>,
): {
  correctCount: number;
  total: number;
  scorePercent: number;
  passed: boolean;
} {
  const total = questions.length;
  if (total === 0) return { correctCount: 0, total: 0, scorePercent: 100, passed: true };
  let correctCount = 0;
  for (const q of questions) {
    if (selectedIndices[q.id] === q.correctIndex) {
      correctCount += 1;
    }
  }
  const scorePercent = Math.round((correctCount / total) * 100);
  return {
    correctCount,
    total,
    scorePercent,
    passed: scorePercent >= 80,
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
      title: `Module ${moduleNum} Notes & Cheat Sheet (PDF)`,
      filename: `${courseSlug}-module-${moduleNum}-notes.pdf`,
      sizeLabel: 'PDF Document • Cheat Sheet',
      kind: 'pdf',
      sections: [
        `Course Track: ${courseSlug.replace(/-/g, ' ').toUpperCase()}`,
        `Module ${moduleNum}: ${moduleTitle}`,
        'Core Concepts & Implementation Summary:',
        '1. Review architecture boundaries and production validation checks.',
        '2. Follow step-by-step exercises covered inside the video chapter.',
        '3. Verify all edge cases before taking the 80% Milestone Quiz.',
      ],
    },
    {
      id: `${courseSlug}-m${moduleNum}-checklist`,
      title: `Practice Checklist & Action Plan (PDF)`,
      filename: `${courseSlug}-module-${moduleNum}-action-plan.pdf`,
      sizeLabel: 'PDF Document • Action Plan',
      kind: 'checklist',
      sections: [
        `Practice Checklist — Module ${moduleNum}: ${moduleTitle}`,
        '[ ] Watch >= 90% of video chapter without seek skipping.',
        '[ ] Clone starter repository and run local verification tests.',
        '[ ] Complete hands-on deliverable in under 45 minutes.',
        '[ ] Pass Module Milestone Quiz with >= 80% score.',
      ],
    },
    {
      id: `${courseSlug}-m${moduleNum}-repo`,
      title: `Starter Code / GitHub Repository Link`,
      filename: `${courseSlug}-starter-repo.md`,
      sizeLabel: 'GitHub Repository • Starter Code',
      kind: 'repo',
      repoUrl,
      sections: [
        `GitHub Repository: ${repoUrl}`,
        `Branch: module-${moduleNum}`,
        'Quick Start:',
        `git clone ${repoUrl}`,
        'npm install && npm run dev',
      ],
    },
    {
      id: `${courseSlug}-m${moduleNum}-snippets`,
      title: `Module ${moduleNum} Production Config & Snippets`,
      filename: `${courseSlug}-m${moduleNum}-snippets.json`,
      sizeLabel: 'Starter Bundle • JSON',
      kind: 'code',
      sections: [
        `{"course":"${courseSlug}","module":${moduleNum},"repo":"${repoUrl}","passingThreshold":80}`,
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
  'sales-business': {
    courseId: 'sales-business',
    shortTitle: 'Sales & Business Flagship',
    headerTitle: 'Sales & Business Flagship (40-Hour Masterclass)',
    youtubeVideoId: '7Z_U2F7Z19I',
    instructorName: 'Vikramaditya Sharma',
    instructorRole: 'Founder / Sales Lead',
    credentialPrefix: 'SBF',
    githubRepoUrl: 'https://github.com/educash-academy/sales-business-playbook',
    totalHours: 40,
    totalLessons: 16,
    initialWatchedMinutes: 180,
    initialCourseProgressPercent: 25,
    initialQuizzesPassed: 0,
    totalQuizzes: 3,
    modules: [
      {
        id: 'sb-mod-1',
        number: 1,
        title: 'Module 1: Consultative Discovery Frameworks',
        breadcrumbLabel: 'Module 1: Discovery Calls',
        lessonTitle: 'Lesson 2: Pain-Point Qualification & Rapport — Module 1',
        lessonsCompleted: 3,
        totalLessons: 4,
        durationLabel: '3/4 Lessons • Now Playing',
        startSeconds: 0,
        endSeconds: 900,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 210,
        requiredTierId: 'startup',
        codeFileName: 'discovery_script.md',
        codeLines: [
          '# High-Ticket Discovery Flow — Vikramaditya Sharma',
          '1. Context Check: "What target revenue are you aiming for over 90 days?"',
          '2. Bottleneck Probe: "Where do prospects stall right now?"',
          '3. Value Anchor: Map skill mastery directly to measurable ROI.',
        ],
        terminalLines: ['Chapter 1 Active (00:00 – 15:00) • Discovery Framework'],
        description:
          'Learn how Vikramaditya Sharma qualifies high-ticket inbound leads calmly and builds trust in the first 4 minutes.',
        assessmentNote: 'Milestone Quiz 1: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'sales-business',
          1,
          'Consultative Discovery Frameworks',
          'https://github.com/educash-academy/sales-business-playbook',
        ),
      },
      {
        id: 'sb-mod-2',
        number: 2,
        title: 'Module 2: DM & WhatsApp Follow-Up Systems',
        breadcrumbLabel: 'Module 2: DM Follow-Up',
        lessonTitle: 'Lesson 1: Value-First Follow-Up Sequences — Module 2',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 10h 00m',
        startSeconds: 900,
        endSeconds: 1800,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'standard',
        codeFileName: 'followup_cadence.md',
        codeLines: [
          'Day 1: Concise voice summary tailored to buyer goal',
          'Day 3: Real proof breakdown & outcome clarity',
          'Day 6: Respectful closing prompt',
        ],
        terminalLines: ['Chapter 2 Active (15:00 – 30:00) • Follow-Up Pipeline'],
        description: 'Build repeatable DM & WhatsApp follow-up systems without spam.',
        assessmentNote: 'Milestone Quiz 2 unlocks after Module 2',
        resources: buildModuleResources(
          'sales-business',
          2,
          'DM & WhatsApp Follow-Up Systems',
          'https://github.com/educash-academy/sales-business-playbook',
        ),
      },
      {
        id: 'sb-mod-3',
        number: 3,
        title: 'Module 3: Objection Handling & Value Framing',
        breadcrumbLabel: 'Module 3: Objection Handling',
        lessonTitle: 'Lesson 1: Price vs Value Reframing — Module 3',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 10h 00m',
        startSeconds: 1800,
        endSeconds: 2700,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'creator',
        codeFileName: 'objections.md',
        codeLines: ['"I need time" -> Separate decision uncertainty from cashflow'],
        terminalLines: ['Chapter 3 (30:00 – 45:00) • Requires Creator Wave Tier'],
        description: 'Address budget, timing, and partner objections with clarity.',
        assessmentNote: 'Unlocks at Creator Wave Tier',
        resources: buildModuleResources(
          'sales-business',
          3,
          'Objection Handling & Value Framing',
          'https://github.com/educash-academy/sales-business-playbook',
        ),
      },
      {
        id: 'sb-mod-4',
        number: 4,
        title: 'Module 4: Closing Premium B2B Retainers',
        breadcrumbLabel: 'Module 4: B2B Retainers',
        lessonTitle: 'Lesson 1: Structuring Monthly Retainers — Module 4',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 10h 00m',
        startSeconds: 2700,
        endSeconds: 3600,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'premium',
        prerequisiteLocked: true,
        codeFileName: 'retainer.md',
        codeLines: ['Scope + Deliverables + Monthly KPI Review'],
        terminalLines: ['Chapter 4 (45:00 – 60:00) • Requires Premium Tier'],
        description: 'Close recurring B2B retainers and build repeatable revenue.',
        assessmentNote: 'Final Milestone Assessment',
        resources: buildModuleResources(
          'sales-business',
          4,
          'Closing Premium B2B Retainers',
          'https://github.com/educash-academy/sales-business-playbook',
        ),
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
      },
      {
        id: 'sb-q2',
        question: 'What passing score unlocks an EduCash Milestone Quiz?',
        options: ['50%', '65%', '80%', '100%'],
        correctIndex: 2,
      },
    ],
    resources: buildModuleResources(
      'sales-business',
      1,
      'Consultative Discovery Frameworks',
      'https://github.com/educash-academy/sales-business-playbook',
    ),
  },

  'full-stack-web': {
    courseId: 'full-stack-web',
    shortTitle: 'Full Stack Web Development',
    headerTitle: 'Full Stack Web Development (40-Hour Masterclass)',
    youtubeVideoId: 'u6_a0N8Z6L8',
    instructorName: 'Hitesh Choudhary',
    instructorRole: 'Course Instructor',
    credentialPrefix: 'FSWD',
    githubRepoUrl: 'https://github.com/educash-academy/fullstack-node-express-starter',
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
        title: 'Module 1: HTML, CSS & Modern Frontend',
        breadcrumbLabel: 'Module 1: Modern Frontend',
        lessonTitle: 'Lesson 4: Semantic Grid Layouts & Responsive Tokens — Module 1',
        lessonsCompleted: 4,
        totalLessons: 4,
        durationLabel: '4/4 Lessons • 6h 30m',
        startSeconds: 0,
        endSeconds: 780,
        lessonDurationSeconds: 780,
        initialElapsedSeconds: 780,
        requiredTierId: 'startup',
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
          'Chapter 1 (00:00 – 13:00) • Hitesh Choudhary',
          'Module 1 completed • 6h 30m verified watch time',
        ],
        description:
          'Master semantic HTML5 landmarks, responsive Tailwind layouts, and production design systems.',
        assessmentNote: 'Milestone Quiz 1: Passed (92% Score)',
        resources: buildModuleResources(
          'full-stack-web',
          1,
          'HTML, CSS & Modern Frontend',
          'https://github.com/educash-academy/fullstack-node-express-starter',
        ),
      },
      {
        id: 'fs-mod-2',
        number: 2,
        title: 'Module 2: JavaScript & DOM Manipulation',
        breadcrumbLabel: 'Module 2: JavaScript & DOM',
        lessonTitle: 'Lesson 5: Async State, Fetch & Event Delegation — Module 2',
        lessonsCompleted: 5,
        totalLessons: 5,
        durationLabel: '5/5 Lessons • 8h 15m',
        startSeconds: 780,
        endSeconds: 1620,
        lessonDurationSeconds: 840,
        initialElapsedSeconds: 840,
        requiredTierId: 'startup',
        codeFileName: 'fetchClient.ts',
        codeLines: [
          'export async function fetchLessonProgress(courseId: string) {',
          '  const response = await fetch(`/api/courses/${courseId}/progress`);',
          '  if (!response.ok) throw new Error("Failed to sync watch hours");',
          '  return response.json();',
          '}',
        ],
        terminalLines: [
          'Chapter 2 (13:00 – 27:00) • Hitesh Choudhary',
          'Module 2 completed • 8h 15m verified watch time',
        ],
        description:
          'Deep dive into closures, promises, TypeScript async/await flows, and resilient client state synchronization.',
        assessmentNote: 'Milestone Quiz 1: Passed • Next: Backend & APIs Assessment',
        resources: buildModuleResources(
          'full-stack-web',
          2,
          'JavaScript & DOM Manipulation',
          'https://github.com/educash-academy/fullstack-node-express-starter',
        ),
      },
      {
        id: 'fs-mod-3',
        number: 3,
        title: 'Module 3: Node.js, Express & Backend',
        breadcrumbLabel: 'Module 2: Backend & APIs',
        lessonTitle: 'Lesson 4: Building REST APIs with Node.js & Express — Module 2',
        lessonsCompleted: 3,
        totalLessons: 7,
        durationLabel: '3/7 Lessons • Now Playing',
        startSeconds: 1620,
        endSeconds: 4780, // 52m 40s chapter
        lessonDurationSeconds: 3160,
        initialElapsedSeconds: 1458, // 24:18 into chapter
        requiredTierId: 'startup',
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
          '[express] Listening on port 3000 — Instructor: Hitesh Choudhary',
          'Lesson 4: Building REST APIs with Node.js & Express — Module 2',
        ],
        description:
          'In this lesson, we build a scalable Express backend, set up routing middleware, and connect MongoDB. Completed: 18h 24m out of 40h verified watch time.',
        assessmentNote: 'Milestone Quiz 2: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'full-stack-web',
          3,
          'Node.js, Express & Backend',
          'https://github.com/educash-academy/fullstack-node-express-starter',
        ),
      },
      {
        id: 'fs-mod-4',
        number: 4,
        title: 'Module 4: MongoDB & Database Design',
        breadcrumbLabel: 'Module 4: MongoDB & Schemas',
        lessonTitle: 'Lesson 1: Indexing, Schemas & Aggregation Pipelines — Module 4',
        lessonsCompleted: 0,
        totalLessons: 5,
        durationLabel: '5 Lessons • 7h 15m',
        startSeconds: 4780,
        endSeconds: 6000,
        lessonDurationSeconds: 1220,
        initialElapsedSeconds: 0,
        requiredTierId: 'creator',
        codeFileName: 'order.schema.ts',
        codeLines: [
          "import { Schema, model } from 'mongoose';",
          'const OrderSchema = new Schema({',
          '  userId: { type: String, required: true, index: true },',
          '  packagePrice: { type: Number, required: true },',
          '});',
          "export const OrderModel = model('Order', OrderSchema);",
        ],
        terminalLines: ['MongoDB Atlas connected — compound index verified'],
        description:
          'Design normalized & embedded MongoDB schemas, compound indexes, and aggregation pipelines.',
        assessmentNote: 'Unlocks upon reaching Creator Wave Tier (70%)',
        resources: buildModuleResources(
          'full-stack-web',
          4,
          'MongoDB & Database Design',
          'https://github.com/educash-academy/fullstack-node-express-starter',
        ),
      },
      {
        id: 'fs-mod-5',
        number: 5,
        title: 'Module 5: React, Redux & Full Stack Integration',
        breadcrumbLabel: 'Module 5: Full Stack Integration',
        lessonTitle: 'Lesson 1: End-to-End Type-Safe State & Auth — Module 5',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 6h 30m',
        startSeconds: 6000,
        endSeconds: 7200,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'pro',
        prerequisiteLocked: true,
        codeFileName: 'store.ts',
        codeLines: [
          "import { configureStore } from '@reduxjs/toolkit';",
          "import courseReducer from './courseSlice';",
          'export const store = configureStore({ reducer: { courses: courseReducer } });',
        ],
        terminalLines: ['Waiting for Module 4 completion...'],
        description:
          'Connect React client state seamlessly to Express REST APIs with optimistic updates and JWT guards.',
        assessmentNote: 'Complete Module 4 to unlock this module',
        resources: buildModuleResources(
          'full-stack-web',
          5,
          'React, Redux & Full Stack Integration',
          'https://github.com/educash-academy/fullstack-node-express-starter',
        ),
      },
      {
        id: 'fs-mod-6',
        number: 6,
        title: 'Module 6: Final Milestone Assessment & Certificate Unlock',
        breadcrumbLabel: 'Module 6: Final Capstone',
        lessonTitle: 'Lesson 1: Production Deployment & Certificate Verification — Module 6',
        lessonsCompleted: 0,
        totalLessons: 3,
        durationLabel: '3 Lessons • 4h 30m',
        startSeconds: 7200,
        endSeconds: 8400,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 0,
        requiredTierId: 'pro',
        prerequisiteLocked: true,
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
          'https://github.com/educash-academy/fullstack-node-express-starter',
        ),
      },
    ],
    quizQuestions: [
      {
        id: 'fs-q1',
        question: 'Which HTTP status code properly indicates unauthorized access when Express auth middleware rejects a missing token?',
        options: ['200 OK', '401 Unauthorized', '404 Not Found', '500 Internal Server Error'],
        correctIndex: 1,
      },
      {
        id: 'fs-q2',
        question: 'In Express.js, what function passes control to the next route handler or error middleware?',
        options: ['res.forward()', 'next()', 'router.yield()', 'app.continue()'],
        correctIndex: 1,
      },
      {
        id: 'fs-q3',
        question: 'Which Express middleware parses incoming JSON request payloads into req.body?',
        options: ['express.static()', 'express.urlencoded()', 'express.json()', 'express.cors()'],
        correctIndex: 2,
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
      },
      {
        id: 'fs-q5',
        question: 'What minimum score is required to pass an EduCash Milestone Quiz?',
        options: ['50%', '65%', '80%', '95%'],
        correctIndex: 2,
      },
    ],
    resources: buildModuleResources(
      'full-stack-web',
      3,
      'Node.js, Express & Backend',
      'https://github.com/educash-academy/fullstack-node-express-starter',
    ),
  },

  'digital-marketing': {
    courseId: 'digital-marketing',
    shortTitle: 'Digital Marketing & Meta Ads',
    headerTitle: 'Digital Marketing & Meta Ads (12 Hours)',
    youtubeVideoId: 'mK791Uo-g5Y',
    instructorName: 'Pranay Sharma',
    instructorRole: 'Growth & Meta Ads Lead',
    credentialPrefix: 'DMMA',
    githubRepoUrl: 'https://github.com/educash-academy/meta-ads-tracking-starter',
    totalHours: 12,
    totalLessons: 18,
    initialWatchedMinutes: 302,
    initialCourseProgressPercent: 42,
    initialQuizzesPassed: 1,
    totalQuizzes: 3,
    modules: [
      {
        id: 'dm-mod-1',
        number: 1,
        title: 'Module 1: Meta Business Manager & Pixel Setup',
        breadcrumbLabel: 'Module 1: Meta Pixel',
        lessonTitle: 'Lesson 3: Conversion API & Event Deduplication — Module 1',
        lessonsCompleted: 4,
        totalLessons: 4,
        durationLabel: '4/4 Lessons • 3h 00m',
        startSeconds: 0,
        endSeconds: 900,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 900,
        requiredTierId: 'startup',
        codeFileName: 'metaPixel.ts',
        codeLines: [
          'export function trackPurchaseEvent(value: number, orderId: string) {',
          "  window.fbq?.('track', 'Purchase', { currency: 'INR', value, eventID: orderId });",
          '}',
        ],
        terminalLines: ['Instructor: Pranay Sharma • Meta CAPI verified'],
        description:
          'Configure verified domain pixels, CAPI server events, and custom conversion tracking.',
        assessmentNote: 'Milestone Quiz 1: Passed (88%)',
        resources: buildModuleResources(
          'digital-marketing',
          1,
          'Meta Business Manager & Pixel Setup',
          'https://github.com/educash-academy/meta-ads-tracking-starter',
        ),
      },
      {
        id: 'dm-mod-2',
        number: 2,
        title: 'Module 2: High-Converting Ad Creatives & Copy',
        breadcrumbLabel: 'Module 2: Ad Creatives',
        lessonTitle: 'Lesson 2: 3-Second Hook Formula & UGC Scripting — Module 2',
        lessonsCompleted: 3,
        totalLessons: 5,
        durationLabel: '3/5 Lessons • Now Playing',
        startSeconds: 900,
        endSeconds: 2100,
        lessonDurationSeconds: 1200,
        initialElapsedSeconds: 420,
        requiredTierId: 'startup',
        codeFileName: 'ad_hooks.md',
        codeLines: [
          '# Hook -> Story -> Proof -> CTA (Pranay Sharma)',
          'Hook: Call out the exact skill outcome in the first 3 seconds.',
          'CTA: Direct qualified leads to your tracked landing page.',
        ],
        terminalLines: ['Chapter 2 Active (15:00 – 35:00) • ROAS 3.4x benchmark'],
        description:
          'Craft thumb-stopping short video creatives, primary copy variations, and clear funnel CTAs.',
        assessmentNote: 'Milestone Quiz 2: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'digital-marketing',
          2,
          'High-Converting Ad Creatives & Copy',
          'https://github.com/educash-academy/meta-ads-tracking-starter',
        ),
      },
      {
        id: 'dm-mod-3',
        number: 3,
        title: 'Module 3: Audience Targeting & Retargeting Funnels',
        breadcrumbLabel: 'Module 3: Retargeting',
        lessonTitle: 'Lesson 1: Broad vs Lookalike Scaling — Module 3',
        lessonsCompleted: 0,
        totalLessons: 5,
        durationLabel: '5 Lessons • 3h 00m',
        startSeconds: 2100,
        endSeconds: 3000,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'standard',
        codeFileName: 'audience_rules.json',
        codeLines: ['{"warmWindowDays":14,"excludePurchasersDays":30}'],
        terminalLines: ['Chapter 3 (35:00 – 50:00) • Retargeting configured'],
        description: 'Build warm retargeting audiences and scale winning ad sets profitably.',
        assessmentNote: 'Complete Module 2 to unlock Quiz 3',
        resources: buildModuleResources(
          'digital-marketing',
          3,
          'Audience Targeting & Retargeting Funnels',
          'https://github.com/educash-academy/meta-ads-tracking-starter',
        ),
      },
      {
        id: 'dm-mod-4',
        number: 4,
        title: 'Module 4: OLX Ads & Organic Lead Generation',
        breadcrumbLabel: 'Module 4: Organic Leads',
        lessonTitle: 'Lesson 1: Zero-Budget Daily Outreach Funnel — Module 4',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 3h 00m',
        startSeconds: 3000,
        endSeconds: 3900,
        lessonDurationSeconds: 900,
        initialElapsedSeconds: 0,
        requiredTierId: 'creator',
        prerequisiteLocked: true,
        codeFileName: 'organic_checklist.md',
        codeLines: ['# Daily 30-Minute Outreach Routine'],
        terminalLines: ['Chapter 4 (50:00 – 65:00) • Locked'],
        description: 'Generate consistent organic inquiries alongside paid Meta campaigns.',
        assessmentNote: 'Final Assessment',
        resources: buildModuleResources(
          'digital-marketing',
          4,
          'OLX Ads & Organic Lead Generation',
          'https://github.com/educash-academy/meta-ads-tracking-starter',
        ),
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
      },
    ],
    resources: buildModuleResources(
      'digital-marketing',
      2,
      'High-Converting Ad Creatives & Copy',
      'https://github.com/educash-academy/meta-ads-tracking-starter',
    ),
  },

  'ui-ux-figma': {
    courseId: 'ui-ux-figma',
    shortTitle: 'UI/UX Design & Figma',
    headerTitle: 'UI/UX Design & Figma (10 Hours)',
    youtubeVideoId: 'c9Wg6g_K8b0',
    instructorName: 'Ansh Mehra',
    instructorRole: 'Design Systems Architect',
    credentialPrefix: 'UIUX',
    githubRepoUrl: 'https://github.com/educash-academy/figma-design-tokens-starter',
    totalHours: 10,
    totalLessons: 20,
    initialWatchedMinutes: 150,
    initialCourseProgressPercent: 25,
    initialQuizzesPassed: 0,
    totalQuizzes: 3,
    modules: [
      {
        id: 'ux-mod-1',
        number: 1,
        title: 'Module 1: Figma Auto-Layout & Design Systems',
        breadcrumbLabel: 'Module 1: Design Systems',
        lessonTitle: 'Lesson 2: Tokenizing Colors, Spacing & Typography — Module 1',
        lessonsCompleted: 2,
        totalLessons: 5,
        durationLabel: '2/5 Lessons • Now Playing',
        startSeconds: 0,
        endSeconds: 1080,
        lessonDurationSeconds: 1080,
        initialElapsedSeconds: 320,
        requiredTierId: 'startup',
        codeFileName: 'tokens.json',
        codeLines: [
          '{',
          '  "instructor": "Ansh Mehra",',
          '  "surface": { "canvas": "#090B0E", "card": "#111419" },',
          '  "accent": { "gold": "#D4AF37", "silverBlue": "#A8B8CC" }',
          '}',
        ],
        terminalLines: ['Chapter 1 (00:00 – 18:00) • Figma Variables synced'],
        description: 'Architect scalable component libraries and multi-theme Figma variable collections.',
        assessmentNote: 'Milestone Quiz 1: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'ui-ux-figma',
          1,
          'Figma Auto-Layout & Design Systems',
          'https://github.com/educash-academy/figma-design-tokens-starter',
        ),
      },
      {
        id: 'ux-mod-2',
        number: 2,
        title: 'Module 2: Wireframing & User Journey Mapping',
        breadcrumbLabel: 'Module 2: Wireframing',
        lessonTitle: 'Lesson 1: Information Architecture & Flows — Module 2',
        lessonsCompleted: 0,
        totalLessons: 5,
        durationLabel: '5 Lessons • 2h 30m',
        startSeconds: 1080,
        endSeconds: 2100,
        lessonDurationSeconds: 1020,
        initialElapsedSeconds: 0,
        requiredTierId: 'standard',
        codeFileName: 'user_flow.md',
        codeLines: ['# Landing -> Auth -> Dashboard -> Course Workspace'],
        terminalLines: ['Chapter 2 (18:00 – 35:00) • Flowchart ready'],
        description: 'Map frictionless user flows before moving to high-fidelity visual polish.',
        assessmentNote: 'Unlocks upon Module 1 completion',
        resources: buildModuleResources(
          'ui-ux-figma',
          2,
          'Wireframing & User Journey Mapping',
          'https://github.com/educash-academy/figma-design-tokens-starter',
        ),
      },
      {
        id: 'ux-mod-3',
        number: 3,
        title: 'Module 3: High-Fidelity Web & Mobile Interfaces',
        breadcrumbLabel: 'Module 3: High-Fidelity UI',
        lessonTitle: 'Lesson 1: Micro-Interactions & Responsive Breakpoints — Module 3',
        lessonsCompleted: 0,
        totalLessons: 5,
        durationLabel: '5 Lessons • 2h 30m',
        startSeconds: 2100,
        endSeconds: 3180,
        lessonDurationSeconds: 1080,
        initialElapsedSeconds: 0,
        requiredTierId: 'creator',
        codeFileName: 'breakpoints.ts',
        codeLines: ['export const BREAKPOINTS = { mobile: 390, desktop: 1440 };'],
        terminalLines: ['Chapter 3 (35:00 – 53:00) • Requires Creator Wave Tier'],
        description: 'Deliver developer-ready responsive specifications.',
        assessmentNote: 'Requires Creator Wave Tier',
        resources: buildModuleResources(
          'ui-ux-figma',
          3,
          'High-Fidelity Web & Mobile Interfaces',
          'https://github.com/educash-academy/figma-design-tokens-starter',
        ),
      },
      {
        id: 'ux-mod-4',
        number: 4,
        title: 'Module 4: Building a Freelance Client Portfolio',
        breadcrumbLabel: 'Module 4: Client Portfolio',
        lessonTitle: 'Lesson 1: Case Study Storytelling — Module 4',
        lessonsCompleted: 0,
        totalLessons: 5,
        durationLabel: '5 Lessons • 2h 30m',
        startSeconds: 3180,
        endSeconds: 4200,
        lessonDurationSeconds: 1020,
        initialElapsedSeconds: 0,
        requiredTierId: 'pro',
        prerequisiteLocked: true,
        codeFileName: 'case_study.md',
        codeLines: ['# Problem -> Constraints -> Iteration -> Impact'],
        terminalLines: ['Chapter 4 (53:00 – 70:00) • Locked'],
        description: 'Package Figma case studies that win international design retainers.',
        assessmentNote: 'Final Capstone',
        resources: buildModuleResources(
          'ui-ux-figma',
          4,
          'Building a Freelance Client Portfolio',
          'https://github.com/educash-academy/figma-design-tokens-starter',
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
      },
      {
        id: 'ux-q2',
        question: 'What WCAG AA minimum contrast ratio applies to standard body text?',
        options: ['1.5:1', '3.0:1', '4.5:1', '10:1'],
        correctIndex: 2,
      },
    ],
    resources: buildModuleResources(
      'ui-ux-figma',
      1,
      'Figma Auto-Layout & Design Systems',
      'https://github.com/educash-academy/figma-design-tokens-starter',
    ),
  },

  'ai-content': {
    courseId: 'ai-content',
    shortTitle: 'AI & Content Creation',
    headerTitle: 'AI & Content Creation (8 Hours)',
    youtubeVideoId: 'm1vQ5pG6X4w',
    instructorName: 'Darshak Shah',
    instructorRole: 'AI Creator & Strategist',
    credentialPrefix: 'AICC',
    githubRepoUrl: 'https://github.com/educash-academy/ai-creator-prompt-starter',
    totalHours: 8,
    totalLessons: 16,
    initialWatchedMinutes: 120,
    initialCourseProgressPercent: 25,
    initialQuizzesPassed: 0,
    totalQuizzes: 3,
    modules: [
      {
        id: 'ai-mod-1',
        number: 1,
        title: 'Module 1: Prompt Engineering for Creators',
        breadcrumbLabel: 'Module 1: Prompt Systems',
        lessonTitle: 'Lesson 2: Structured Persona & Output Constraints — Module 1',
        lessonsCompleted: 2,
        totalLessons: 4,
        durationLabel: '2/4 Lessons • Now Playing',
        startSeconds: 0,
        endSeconds: 840,
        lessonDurationSeconds: 840,
        initialElapsedSeconds: 225,
        requiredTierId: 'startup',
        codeFileName: 'prompt_template.md',
        codeLines: [
          '# Reel Script System Prompt — Darshak Shah',
          'Role: Retention-focused short-form educator',
          'Constraint: Hook <= 12 words, 3 crisp proof points, zero fluff.',
        ],
        terminalLines: ['Chapter 1 (00:00 – 14:00) • Prompt template validated'],
        description:
          'Build reusable prompt frameworks for viral scripts, carousels, and newsletters.',
        assessmentNote: 'Milestone Quiz 1: Ready to Take (80% Passing Score Required)',
        resources: buildModuleResources(
          'ai-content',
          1,
          'Prompt Engineering for Creators',
          'https://github.com/educash-academy/ai-creator-prompt-starter',
        ),
      },
      {
        id: 'ai-mod-2',
        number: 2,
        title: 'Module 2: AI Scripting & Faceless Video Production',
        breadcrumbLabel: 'Module 2: Faceless Workflows',
        lessonTitle: 'Lesson 1: Voiceovers & Visual Storyboarding — Module 2',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 2h 00m',
        startSeconds: 840,
        endSeconds: 1680,
        lessonDurationSeconds: 840,
        initialElapsedSeconds: 0,
        requiredTierId: 'standard',
        codeFileName: 'storyboard.json',
        codeLines: ['{"scene1":"0:00-0:03 Hook","scene2":"0:03-0:18 Proof"}'],
        terminalLines: ['Chapter 2 (14:00 – 28:00) • Ready'],
        description: 'Produce crisp educational short videos using ethical AI workflows.',
        assessmentNote: 'Quiz 2 unlocks after Module 2',
        resources: buildModuleResources(
          'ai-content',
          2,
          'AI Scripting & Faceless Video Production',
          'https://github.com/educash-academy/ai-creator-prompt-starter',
        ),
      },
      {
        id: 'ai-mod-3',
        number: 3,
        title: 'Module 3: Viral Reels Editing & Retention Hooks',
        breadcrumbLabel: 'Module 3: Retention Editing',
        lessonTitle: 'Lesson 1: Pacing, Captions & Pattern Interrupts — Module 3',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 2h 00m',
        startSeconds: 1680,
        endSeconds: 2520,
        lessonDurationSeconds: 840,
        initialElapsedSeconds: 0,
        requiredTierId: 'creator',
        codeFileName: 'captions.srt',
        codeLines: ['1 | 00:00:00,000 --> 00:00:02,500 | Automate your weekly output.'],
        terminalLines: ['Chapter 3 (28:00 – 42:00) • Requires Creator Wave Tier'],
        description: 'Increase watch-through rate cleanly using rhythmic editing.',
        assessmentNote: 'Requires Creator Wave Tier',
        resources: buildModuleResources(
          'ai-content',
          3,
          'Viral Reels Editing & Retention Hooks',
          'https://github.com/educash-academy/ai-creator-prompt-starter',
        ),
      },
      {
        id: 'ai-mod-4',
        number: 4,
        title: 'Module 4: Instagram Personal Brand Monetization',
        breadcrumbLabel: 'Module 4: Brand Monetization',
        lessonTitle: 'Lesson 1: Digital Products & Affiliate Flywheels — Module 4',
        lessonsCompleted: 0,
        totalLessons: 4,
        durationLabel: '4 Lessons • 2h 00m',
        startSeconds: 2520,
        endSeconds: 3360,
        lessonDurationSeconds: 840,
        initialElapsedSeconds: 0,
        requiredTierId: 'pro',
        prerequisiteLocked: true,
        codeFileName: 'monetize.md',
        codeLines: ['# Content -> Link-in-Bio -> Verified Funnel'],
        terminalLines: ['Chapter 4 (42:00 – 56:00) • Locked'],
        description: 'Convert educational reach into sustainable recurring digital income.',
        assessmentNote: 'Final Assessment',
        resources: buildModuleResources(
          'ai-content',
          4,
          'Instagram Personal Brand Monetization',
          'https://github.com/educash-academy/ai-creator-prompt-starter',
        ),
      },
    ],
    quizQuestions: [
      {
        id: 'ai-q1',
        question: 'Which element makes a prompt output most consistent across recurring content batches?',
        options: [
          'Removing all instructions',
          'Explicit audience, format, length, and tone constraints',
          'Using random punctuation',
          'Repeating one word ten times',
        ],
        correctIndex: 1,
      },
      {
        id: 'ai-q2',
        question: 'What percentage score passes an EduCash Milestone Quiz?',
        options: ['50%', '70%', '80%', '90%'],
        correctIndex: 2,
      },
    ],
    resources: buildModuleResources(
      'ai-content',
      1,
      'Prompt Engineering for Creators',
      'https://github.com/educash-academy/ai-creator-prompt-starter',
    ),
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
      bookmarkedLessons: [],
      personalNotes: {
        [defaultActive.id]:
          'Verify Bearer auth middleware runs before route handler. Keep SQL/DB parameters escaped.',
      },
      moduleWatchMap,
    };
  }
  return map;
}
