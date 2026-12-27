import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_WORKSPACES,
  buildPrintableCertificateHtml,
  computeCertificateStats,
  createInitialProgressMap,
  evaluateWatchHeartbeat,
  formatTimerSeconds,
  formatWatchHoursSummary,
  generateCredentialId,
  getCourseWorkspace,
  getQuizQuestionSet,
  gradeMilestoneQuiz,
  isModuleUnlocked,
} from './learningWorkspace';

test('hard-wires all 5 requested YouTube Video IDs, instructors, and sequential chapters', () => {
  assert.equal(COURSE_WORKSPACES['sales-business'].youtubeVideoId, '7Z_U2F7Z19I');
  assert.equal(COURSE_WORKSPACES['sales-business'].instructorName, 'Vikramaditya Sharma');

  assert.equal(COURSE_WORKSPACES['full-stack-web'].youtubeVideoId, 'u6_a0N8Z6L8');
  assert.equal(COURSE_WORKSPACES['full-stack-web'].instructorName, 'Hitesh Choudhary');

  assert.equal(COURSE_WORKSPACES['digital-marketing'].youtubeVideoId, 'mK791Uo-g5Y');
  assert.equal(COURSE_WORKSPACES['digital-marketing'].instructorName, 'Pranay Sharma');

  assert.equal(COURSE_WORKSPACES['ui-ux-figma'].youtubeVideoId, 'c9Wg6g_K8b0');
  assert.equal(COURSE_WORKSPACES['ui-ux-figma'].instructorName, 'Ansh Mehra');

  assert.equal(COURSE_WORKSPACES['ai-content'].youtubeVideoId, 'm1vQ5pG6X4w');
  assert.equal(COURSE_WORKSPACES['ai-content'].instructorName, 'Darshak Shah');

  for (const spec of Object.values(COURSE_WORKSPACES)) {
    for (let i = 0; i < spec.modules.length; i += 1) {
      const m = spec.modules[i];
      assert.equal(m.endSeconds > m.startSeconds, true);
      if (i > 0) {
        assert.equal(m.startSeconds, spec.modules[i - 1].endSeconds);
      }
      assert.equal(m.resources.length >= 3, true);
    }
  }
});

test('anti-cheat watch guard credits genuine watch time and blocks seek-ahead jumps', () => {
  const initialRecord = {
    moduleId: 'fs-mod-3',
    totalSecondsWatched: 100,
    lastPositionSeconds: 1700,
    maxSecondsReached: 1700,
    lastHeartbeatWallMs: 100_000,
    completed: false,
  };

  // Legitimate 10s watch in 10s wall-clock time
  const legit = evaluateWatchHeartbeat({
    prev: initialRecord,
    currentPositionSeconds: 1710,
    nowWallMs: 110_000,
    chapterStartSeconds: 1620,
    chapterEndSeconds: 2620, // 1000s chapter
    playbackRate: 1,
  });
  assert.equal(legit.seekBlocked, false);
  assert.equal(legit.creditedSeconds, 10);
  assert.equal(legit.next.totalSecondsWatched, 110);

  // Cheat attempt: jumped +400s ahead in only 2s wall-clock time
  const cheatJump = evaluateWatchHeartbeat({
    prev: legit.next,
    currentPositionSeconds: 2110,
    nowWallMs: 112_000,
    chapterStartSeconds: 1620,
    chapterEndSeconds: 2620,
    playbackRate: 1,
  });
  assert.equal(cheatJump.seekBlocked, true);
  assert.equal(cheatJump.creditedSeconds, 0);
  assert.equal(cheatJump.next.totalSecondsWatched, 110);
  assert.equal(cheatJump.next.maxSecondsReached, 1710);
});

test('marks module completed cleanly upon reaching >= 90% verified watch time', () => {
  const res = evaluateWatchHeartbeat({
    prev: {
      moduleId: 'test-mod',
      totalSecondsWatched: 890,
      lastPositionSeconds: 890,
      maxSecondsReached: 890,
      lastHeartbeatWallMs: 50_000,
      completed: false,
    },
    currentPositionSeconds: 902,
    nowWallMs: 62_000,
    chapterStartSeconds: 0,
    chapterEndSeconds: 1000,
    playbackRate: 1,
  });
  assert.equal(res.seekBlocked, false);
  assert.equal(res.next.totalSecondsWatched, 902);
  assert.equal(res.next.completed, true);
});

test('formats watch hours, player timer, and credential IDs cleanly', () => {
  assert.equal(formatWatchHoursSummary(1104, 40), '18h 24m / 40h');
  assert.equal(formatTimerSeconds(1458), '24:18');
  assert.equal(formatTimerSeconds(3160), '52:40');
  assert.equal(generateCredentialId('FSWD', 4821), 'EC-FSWD-2026-4821');
});

test('computes certificate unlock strictly at >=90% watched and all quizzes passed', () => {
  const inProgress = computeCertificateStats({
    watchedMinutes: 1104,
    totalHours: 40,
    quizzesPassed: 1,
    totalQuizzes: 3,
  });
  assert.equal(inProgress.hoursWatchedDecimal, '18.5');
  assert.equal(inProgress.percentWatched, 46);
  assert.equal(inProgress.isUnlocked, false);

  const watchedOnly = computeCertificateStats({
    watchedMinutes: 2400,
    totalHours: 40,
    quizzesPassed: 2,
    totalQuizzes: 3,
  });
  assert.equal(watchedOnly.percentWatched, 100);
  assert.equal(watchedOnly.isUnlocked, false);

  const fullyUnlocked = computeCertificateStats({
    watchedMinutes: 2400,
    totalHours: 40,
    quizzesPassed: 3,
    totalQuizzes: 3,
  });
  assert.equal(fullyUnlocked.percentWatched, 100);
  assert.equal(fullyUnlocked.isUnlocked, true);
});

test('module lock matches Standard Tier vs higher-tier modules in Full Stack Web Development', () => {
  const spec = getCourseWorkspace('full-stack-web');
  const mod3 = spec.modules.find((m) => m.number === 3)!;
  const mod4 = spec.modules.find((m) => m.number === 4)!;
  const mod5 = spec.modules.find((m) => m.number === 5)!;

  assert.equal(isModuleUnlocked(mod3, 'standard').unlocked, true);
  assert.deepEqual(isModuleUnlocked(mod4, 'standard'), {
    unlocked: false,
    reason: 'Locked — Standard Tier',
  });
  assert.equal(isModuleUnlocked(mod4, 'creator').unlocked, true);
  assert.deepEqual(isModuleUnlocked(mod5, 'pro'), {
    unlocked: false,
    reason: 'Locked',
  });
});

test('grades milestone quiz with strict 80% passing score, explanations, and refreshed sets', () => {
  const spec = getCourseWorkspace('full-stack-web');
  const defaultQuestions = getQuizQuestionSet(spec, 0);
  const answersPassing: Record<string, number> = {};
  defaultQuestions.forEach((q, idx) => {
    answersPassing[q.id] = idx < 4 ? q.correctIndex : (q.correctIndex + 1) % q.options.length;
  });
  const passResult = gradeMilestoneQuiz(defaultQuestions, answersPassing);
  assert.equal(passResult.scorePercent, 80);
  assert.equal(passResult.passed, true);
  assert.equal(passResult.questionResults.length, 5);
  assert.equal(passResult.questionResults[4].isCorrect, false);
  assert.ok(passResult.questionResults[4].correctAnswerText.length > 0);
  assert.ok(passResult.questionResults[4].explanation.length > 0);

  const failResult = gradeMilestoneQuiz(defaultQuestions, {
    [defaultQuestions[0].id]: defaultQuestions[0].correctIndex,
  });
  assert.equal(failResult.scorePercent, 20);
  assert.equal(failResult.passed, false);

  const refreshed = getQuizQuestionSet(spec, 1);
  assert.equal(refreshed.length, 5);
  assert.notEqual(refreshed.map((q) => q.id).join(','), defaultQuestions.map((q) => q.id).join(','));
  // Every shuffled question must still point to a valid non-empty correct option
  for (const rq of refreshed) {
    assert.ok(rq.options[rq.correctIndex]);
    assert.ok(rq.explanation.length > 0);
  }
});

test('builds printable certificate HTML safely escaping inputs without Accredited Hours', () => {
  const progress = createInitialProgressMap();
  assert.equal(progress['full-stack-web'].watchedMinutes, 1104);

  const html = buildPrintableCertificateHtml({
    learnerName: 'Rahul <Sharma>',
    courseTitle: 'Full Stack Web Development',
    tierName: 'Standard Tier',
    instructorName: 'Hitesh Choudhary',
    issuedDate: '2026-12-26',
    certificateId: 'EC-FSWD-2026-0001',
  });
  assert.equal(html.includes('Rahul &lt;Sharma&gt;'), true);
  assert.equal(html.includes('EC-FSWD-2026-0001'), true);
  assert.equal(html.includes('Hitesh Choudhary'), true);
  assert.equal(html.includes('Accredited Hours'), false);
});
