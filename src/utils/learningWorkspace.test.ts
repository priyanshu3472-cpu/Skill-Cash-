import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_WORKSPACES,
  buildPrintableCertificateHtml,
  buildYouTubeEmbedUrl,
  computeCertificateStats,
  countChecklistStats,
  createInitialProgressMap,
  evaluateWatchHeartbeat,
  formatTimerSeconds,
  formatWatchHoursSummary,
  generateCredentialId,
  getCourseWorkspace,
  getQuizQuestionSet,
  gradeMilestoneQuiz,
  isModuleUnlocked,
  parseYouTubeSource,
  resolveModuleVideoSource,
} from './learningWorkspace';

test('maps all 5 courses with exact instructors, Drive labels, playlists, youtubeIds, and sequential chapters', () => {
  assert.equal(COURSE_WORKSPACES['ai-content'].instructorName, 'Ishan Sharma / CodeWithHarry');
  assert.equal(COURSE_WORKSPACES['ai-content'].headerTitle, 'AI & Content Creation (Video Creator Curriculum)');
  assert.equal(COURSE_WORKSPACES['ai-content'].modules.length, 5);

  const aiChapters = COURSE_WORKSPACES['ai-content'].modules.flatMap((m) => m.chapters ?? []);
  assert.equal(aiChapters.length, 15);
  assert.equal(aiChapters[0].code, '1.1');
  assert.equal(aiChapters[0].title, 'AI Content Strategy & Niche Positioning');
  assert.equal(aiChapters[0].durationLabel, '20m');
  assert.equal(aiChapters[6].code, '3.1');
  assert.equal(aiChapters[6].title, 'AI Image Generation Fundamentals');
  assert.equal(aiChapters[6].durationLabel, '25m');
  assert.equal(aiChapters[14].code, '5.3');
  assert.equal(aiChapters[14].title, 'Building Reusable Prompt Templates & Workflows');
  assert.equal(aiChapters[14].durationLabel, '25m');

  assert.equal(COURSE_WORKSPACES['digital-marketing'].instructorName, 'WsCube Tech');
  assert.equal(
    COURSE_WORKSPACES['digital-marketing'].youtubeUrl,
    'https://www.youtube.com/watch?v=8OSj90r6aTA',
  );

  assert.equal(COURSE_WORKSPACES['ui-ux-figma'].instructorName, 'Ansh Mehra');
  assert.equal(COURSE_WORKSPACES['ui-ux-figma'].modules.length, 5);

  assert.equal(COURSE_WORKSPACES['sales-business'].instructorName, 'Raj Shamani / Dr. Vivek Bindra');
  assert.equal(
    COURSE_WORKSPACES['sales-business'].youtubeUrl,
    'https://www.youtube.com/watch?v=qwnw1qfPU4Y',
  );

  assert.equal(
    COURSE_WORKSPACES['full-stack-web'].instructorName,
    'Chai aur Code (Hitesh Choudhary) / Apna College',
  );
  assert.equal(
    COURSE_WORKSPACES['full-stack-web'].youtubeUrl,
    'https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
  );

  // Verify CodeHelp by Babbar Module 2 & Coder Army Module 3 instructors & youtubeIds match accurately
  const fsMod2 = COURSE_WORKSPACES['full-stack-web'].modules.find((m) => m.id === 'fs-mod-2');
  assert.equal(fsMod2?.instructorName, 'CodeHelp (Love Babbar)');
  assert.equal(fsMod2?.youtubeId, 'Vi9bxu-M-ag');
  const fsMod3 = COURSE_WORKSPACES['full-stack-web'].modules.find((m) => m.id === 'fs-mod-3');
  assert.equal(fsMod3?.instructorName, 'Coder Army (Rohit Negi)');
  assert.equal(fsMod3?.youtubeId, '1pcikNlDB-4');

  for (const spec of Object.values(COURSE_WORKSPACES)) {
    for (let i = 0; i < spec.modules.length; i += 1) {
      const m = spec.modules[i];
      assert.equal(m.endSeconds > m.startSeconds, true);
      if (i > 0) {
        assert.equal(m.startSeconds, spec.modules[i - 1].endSeconds);
      }
      assert.equal(m.resources.length >= 1, true);
      assert.match(m.youtubeId ?? '', /^[A-Za-z0-9_-]{11}$/, `Module ${m.id} must have a valid 11-char youtubeId`);
      assert.ok((m.instructorName ?? '').trim().length > 0, `Module ${m.id} must have instructorName`);
      for (const ch of m.chapters ?? []) {
        assert.match(ch.youtubeId ?? '', /^[A-Za-z0-9_-]{11}$/, `Chapter ${ch.id} must have a valid 11-char youtubeId`);
      }
    }
  }
});

test('parseYouTubeSource and buildYouTubeEmbedUrl generate valid embed URLs cleanly', () => {
  assert.deepEqual(parseYouTubeSource(''), { kind: 'unconfigured' });
  assert.deepEqual(parseYouTubeSource('[PASTE_AI_CONTENT_YOUTUBE_URL_HERE]'), {
    kind: 'unconfigured',
  });

  const single = parseYouTubeSource('https://www.youtube.com/watch?v=8OSj90r6aTA&t=45s');
  assert.equal(single.kind, 'video');
  assert.equal(single.videoId, '8OSj90r6aTA');
  assert.equal(single.startSeconds, 45);
  assert.equal(
    buildYouTubeEmbedUrl(single),
    'https://www.youtube.com/embed/8OSj90r6aTA?rel=0&modestbranding=1&playsinline=1&enablejsapi=1&start=45',
  );

  const short = parseYouTubeSource('https://youtu.be/gV0J-pWJDVk');
  assert.equal(short.kind, 'video');
  assert.equal(short.videoId, 'gV0J-pWJDVk');
  assert.equal(
    buildYouTubeEmbedUrl(short),
    'https://www.youtube.com/embed/gV0J-pWJDVk?rel=0&modestbranding=1&playsinline=1&enablejsapi=1',
  );

  const playlist = parseYouTubeSource(
    'https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
  );
  assert.equal(playlist.kind, 'playlist');
  assert.equal(playlist.playlistId, 'PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w');
  assert.equal(
    buildYouTubeEmbedUrl(playlist),
    'https://www.youtube.com/embed/videoseries?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w&rel=0&modestbranding=1&playsinline=1&enablejsapi=1',
  );
});

test('resolveModuleVideoSource prioritizes Admin module overrides over built-in module youtubeId defaults', () => {
  const defaultAi = resolveModuleVideoSource({
    courseId: 'ai-content',
    moduleId: 'ai-mod-1',
    hubResources: [],
  });
  assert.equal(defaultAi, 'https://www.youtube.com/watch?v=jhKvoUfMPgc');

  const overriddenAi = resolveModuleVideoSource({
    courseId: 'ai-content',
    moduleId: 'ai-mod-1',
    hubResources: [
      {
        category: 'course_resource',
        courseId: 'ai-content',
        moduleId: 'ai-mod-1',
        slotKey: 'module_video__ai-content__ai-mod-1',
        kind: 'video',
        url: 'https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
        published: true,
      },
    ],
  });
  assert.equal(
    overriddenAi,
    'https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
  );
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

  const legit = evaluateWatchHeartbeat({
    prev: initialRecord,
    currentPositionSeconds: 1710,
    nowWallMs: 110_000,
    chapterStartSeconds: 1620,
    chapterEndSeconds: 2620,
    playbackRate: 1,
  });
  assert.equal(legit.seekBlocked, false);
  assert.equal(legit.creditedSeconds, 10);
  assert.equal(legit.next.totalSecondsWatched, 110);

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

test('computes certificate unlock strictly with watch hours, quizzes, and checklists', () => {
  const inProgress = computeCertificateStats({
    watchedMinutes: 1104,
    totalHours: 40,
    quizzesPassed: 1,
    totalQuizzes: 3,
  });
  assert.equal(inProgress.hoursWatchedDecimal, '18.5');
  assert.equal(inProgress.percentWatched, 46);
  assert.equal(inProgress.isUnlocked, false);

  const missingChecklist = computeCertificateStats({
    watchedMinutes: 420,
    totalHours: 7,
    quizzesPassed: 5,
    totalQuizzes: 5,
    checklistsCompleted: 4,
    totalChecklists: 5,
  });
  assert.equal(missingChecklist.isChecklistComplete, false);
  assert.equal(missingChecklist.isUnlocked, false);

  const aiSpec = getCourseWorkspace('ai-content');
  const fullChecks: Record<string, string[]> = {};
  for (const mod of aiSpec.modules) {
    fullChecks[mod.id] = [...(mod.quickChecklist ?? [])];
  }
  const checklistCounts = countChecklistStats(aiSpec, fullChecks);
  assert.equal(checklistCounts.completedChecklists, 5);
  assert.equal(checklistCounts.totalChecklists, 5);

  const fullyUnlocked = computeCertificateStats({
    watchedMinutes: 420,
    totalHours: 7,
    quizzesPassed: 5,
    totalQuizzes: 5,
    checklistsCompleted: checklistCounts.completedChecklists,
    totalChecklists: checklistCounts.totalChecklists,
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
    instructorName: 'Chai aur Code (Hitesh Choudhary) / Apna College',
    issuedDate: '2026-12-26',
    certificateId: 'EC-FSWD-2026-0001',
  });
  assert.equal(html.includes('Rahul &lt;Sharma&gt;'), true);
  assert.equal(html.includes('EC-FSWD-2026-0001'), true);
  assert.equal(html.includes('Chai aur Code (Hitesh Choudhary) / Apna College'), true);
  assert.equal(html.includes('Accredited Hours'), false);
});
