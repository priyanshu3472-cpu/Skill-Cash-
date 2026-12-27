import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Forward,
  Maximize2,
  Minimize2,
  PlaySquare,
  ShieldAlert,
  SkipForward,
} from 'lucide-react';
import {
  buildYouTubeEmbedUrl,
  formatWatchHoursSummary,
  parseYouTubeSource,
  type ModuleWatchRecord,
  type WorkspaceModule,
} from '../../utils/learningWorkspace';

interface CourseVideoPlayerProps {
  youtubeSource: string;
  instructorName: string;
  playlistLabel?: string;
  activeChapterLabel?: string;
  module: WorkspaceModule;
  watchRecord?: ModuleWatchRecord;
  courseProgressPercent: number;
  watchedMinutes: number;
  totalHours: number;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onNextModule: () => void;
  onHeartbeat: (currentAbsPositionSeconds: number, playbackRate: number) => {
    seekBlocked: boolean;
    completedNow: boolean;
  };
  onCompleteLessonBoost: () => void;
}

export const CourseVideoPlayer: React.FC<CourseVideoPlayerProps> = ({
  youtubeSource,
  instructorName,
  playlistLabel,
  activeChapterLabel,
  module,
  watchRecord,
  courseProgressPercent,
  watchedMinutes,
  totalHours,
  isBookmarked,
  onToggleBookmark,
  onNextModule,
  onHeartbeat,
  onCompleteLessonBoost,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const parsedYouTube = useMemo(() => parseYouTubeSource(youtubeSource), [youtubeSource]);
  const embedUrl = useMemo(() => buildYouTubeEmbedUrl(parsedYouTube), [parsedYouTube]);

  const chapterStart = module.startSeconds;
  const chapterDuration = Math.max(10, module.endSeconds - module.startSeconds);

  const initialOffset = watchRecord
    ? Math.max(0, Math.min(chapterDuration, watchRecord.lastPositionSeconds - chapterStart))
    : module.initialElapsedSeconds;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExpandedFallback, setIsExpandedFallback] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [antiCheatNotice, setAntiCheatNotice] = useState<string | null>(null);
  const [lessonCompletedMarked, setLessonCompletedMarked] = useState(false);

  const latestOffsetRef = useRef(initialOffset);
  const playbackRateRef = useRef(1);

  useEffect(() => {
    latestOffsetRef.current = watchRecord
      ? Math.max(0, Math.min(chapterDuration, watchRecord.lastPositionSeconds - chapterStart))
      : module.initialElapsedSeconds;
    setIsPlaying(false);
    setAntiCheatNotice(null);
    setLessonCompletedMarked(false);
  }, [module.id, embedUrl, chapterStart, chapterDuration, module.initialElapsedSeconds]);

  // Keep local fullscreen state synchronized with native browser fullscreenchange & Escape
  useEffect(() => {
    const handleFullscreenChange = () => {
      const activeEl = document.fullscreenElement;
      const insideThisPlayer = Boolean(
        activeEl && containerRef.current && (activeEl === containerRef.current || containerRef.current.contains(activeEl)),
      );
      setIsFullscreen(insideThisPlayer);
      if (insideThisPlayer) {
        setIsExpandedFallback(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isExpandedFallback) {
        setIsExpandedFallback(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExpandedFallback]);

  // Listen to real YouTube iframe postMessage events (enablejsapi=1) for verified watch-hour sync
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        typeof event.origin !== 'string' ||
        (!event.origin.includes('youtube.com') && !event.origin.includes('youtube-nocookie.com'))
      ) {
        return;
      }

      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }

      if (!payload || payload.event !== 'infoDelivery') return;
      const info = payload.info as Record<string, unknown> | undefined;
      if (!info) return;

      if (typeof info.playbackRate === 'number' && info.playbackRate > 0) {
        playbackRateRef.current = info.playbackRate;
      }
      if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)) {
        latestOffsetRef.current = Math.max(0, Math.min(chapterDuration, info.currentTime));
      }

      if (typeof info.playerState === 'number') {
        if (info.playerState === 1) {
          setIsPlaying(true);
        } else if (info.playerState === 2) {
          setIsPlaying(false);
          onHeartbeat(chapterStart + latestOffsetRef.current, playbackRateRef.current);
        } else if (info.playerState === 0) {
          setIsPlaying(false);
          setLessonCompletedMarked(true);
          onCompleteLessonBoost();
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [chapterStart, chapterDuration, onHeartbeat, onCompleteLessonBoost]);

  // Emit verified watch-hour heartbeat every 10 seconds while real YouTube video plays
  useEffect(() => {
    if (!isPlaying) return;

    const heartbeatInterval = window.setInterval(() => {
      latestOffsetRef.current = Math.min(
        chapterDuration,
        latestOffsetRef.current + Math.round(10 * playbackRateRef.current),
      );
      const res = onHeartbeat(chapterStart + latestOffsetRef.current, playbackRateRef.current);
      if (res.seekBlocked) {
        setAntiCheatNotice('Seek-ahead detected: skip excluded from verified watch-hours.');
      } else {
        setAntiCheatNotice(null);
      }
    }, 10000);

    return () => window.clearInterval(heartbeatInterval);
  }, [isPlaying, chapterStart, chapterDuration, onHeartbeat]);

  const handleIframeLoad = () => {
    try {
      const targetWindow = iframeRef.current?.contentWindow;
      if (!targetWindow) return;
      targetWindow.postMessage(
        JSON.stringify({
          event: 'listening',
          id: module.id,
        }),
        '*',
      );
      targetWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'addEventListener',
          args: ['onStateChange'],
        }),
        '*',
      );
    } catch {
      // ignore cross-origin restrictions if browser blocks postMessage
    }
  };

  const handleShare = async () => {
    try {
      const shareUrl =
        parsedYouTube.watchUrl ??
        `${window.location.origin}/?lesson=${encodeURIComponent(module.id)}`;
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // clipboard optional
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 1800);
  };

  const handleFullscreenToggle = async () => {
    const el = containerRef.current;
    if (!el) return;

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        setIsFullscreen(false);
      }
      return;
    }

    if (isExpandedFallback) {
      setIsExpandedFallback(false);
      return;
    }

    if (typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        // Fallback when nested iframe/sandbox restricts native Fullscreen API
      }
    }
    setIsExpandedFallback(true);
  };

  const handleMarkWatched = () => {
    setLessonCompletedMarked(true);
    onCompleteLessonBoost();
  };

  const watchSummary = formatWatchHoursSummary(watchedMinutes, totalHours);
  const fullViewActive = isFullscreen || isExpandedFallback;

  return (
    <div
      ref={containerRef}
      data-testid="course-video-player"
      className={
        isExpandedFallback
          ? 'fixed inset-0 z-50 flex flex-col bg-[#0B0D11]'
          : isFullscreen
            ? 'flex flex-col w-full h-full bg-[#0B0D11]'
            : 'rounded-xl overflow-hidden border border-slate-200 dark:border-[#232934] bg-[#0B0D11] shadow-sm flex flex-col'
      }
    >
      {/* Lesson Title, Instructor & Player Action Strip (Cleanly Above Video Frame) */}
      <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 bg-[#111419] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-[15px] font-semibold text-white truncate">
            {activeChapterLabel || module.lessonTitle}
          </p>
          <p className="text-[11px] text-[#E5C76B] truncate mt-0.5">
            Instructor: {instructorName}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {parsedYouTube.watchUrl && (
            <a
              href={parsedYouTube.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open video in YouTube"
              className="h-7 sm:h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#F3DC8B] border border-[#D4AF37]/35 inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              <span className="hidden sm:inline">YouTube</span>
            </a>
          )}

          <button
            type="button"
            onClick={onNextModule}
            aria-label="Next module lesson"
            title="Next module"
            className="h-7 sm:h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Next</span>
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label={isBookmarked ? 'Remove from Watch Later' : 'Save to Watch Later'}
            title={isBookmarked ? 'Saved to Watch Later' : 'Watch Later'}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isBookmarked
                ? 'bg-[#D4AF37] text-[#0B1016]'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/10'
            }`}
          >
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Share lesson link"
            title={shareCopied ? 'Link copied' : 'Share lesson'}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            {shareCopied ? (
              <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
            ) : (
              <Forward className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleFullscreenToggle()}
            aria-label={fullViewActive ? 'Exit Full Screen' : 'Full Screen'}
            title={fullViewActive ? 'Exit Full Screen' : 'Full Screen'}
            className="h-7 sm:h-8 px-2.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3DC8B] border border-[#D4AF37]/40 inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {fullViewActive ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {fullViewActive ? 'Exit Full Screen' : 'Full Screen'}
            </span>
          </button>
        </div>
      </div>

      {/* Real Responsive 16:9 YouTube IFrame Player (Zero Overlapping Controls) */}
      <div
        className={
          fullViewActive
            ? 'flex-1 min-h-0 w-full bg-black'
            : 'relative aspect-video w-full bg-black'
        }
      >
        {embedUrl ? (
          <iframe
            ref={iframeRef}
            key={`${module.id}-${embedUrl}`}
            src={embedUrl}
            title={activeChapterLabel || module.lessonTitle}
            onLoad={handleIframeLoad}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-full h-full border-0 block"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#111419] text-slate-300">
            <PlaySquare className="w-10 h-10 text-[#D4AF37] mb-2.5" />
            <p className="text-sm font-semibold text-white">
              {playlistLabel ? `${playlistLabel} — ` : ''}Video Source Pending
            </p>
            <p className="mt-1 text-xs text-slate-400 max-w-md">
              Paste a valid YouTube video URL in Admin &rarr; Courses &amp; Quizzes to stream this lesson.
            </p>
          </div>
        )}
      </div>

      {/* Watch-Hours Tracked Bar Cleanly Below the Video Player */}
      <div className="px-3.5 py-2.5 sm:px-4 bg-[#0F1217] border-t border-[#1E232B] flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-[#D4AF37]'
            }`}
            aria-hidden="true"
          />
          <span className="tabular-nums truncate">
            Watch-Hours Tracked &bull; {watchSummary} ({courseProgressPercent}% Complete)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {antiCheatNotice && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-amber-300">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{antiCheatNotice}</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleMarkWatched}
            className={`px-2.5 py-1 rounded-md border text-[10.5px] sm:text-[11px] font-semibold transition-colors cursor-pointer ${
              lessonCompletedMarked
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-[#F3DC8B]'
            }`}
          >
            {lessonCompletedMarked ? 'Watch Time Logged' : 'Mark Lesson Watched'}
          </button>
        </div>
      </div>
    </div>
  );
};
