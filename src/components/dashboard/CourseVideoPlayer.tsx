import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Forward,
  Maximize,
  Monitor,
  Pause,
  Play,
  Settings,
  ShieldAlert,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatTimerSeconds,
  formatWatchHoursSummary,
  parseYouTubeSource,
  type ModuleWatchRecord,
  type WorkspaceModule,
} from '../../utils/learningWorkspace';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        config: {
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: () => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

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

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const;

let ytApiPromise: Promise<boolean> | null = null;

function ensureYouTubeApi(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(true);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    const timeoutId = window.setTimeout(() => resolve(Boolean(window.YT?.Player)), 3500);

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (prevCallback) prevCallback();
      resolve(true);
    };

    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(false);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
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
  const playerWrapperId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);

  const parsedYouTube = useMemo(() => parseYouTubeSource(youtubeSource), [youtubeSource]);

  const chapterStart = module.startSeconds;
  const chapterDuration = Math.max(10, module.endSeconds - module.startSeconds);

  const initialChapterOffset = watchRecord
    ? Math.max(0, Math.min(chapterDuration, watchRecord.lastPositionSeconds - chapterStart))
    : module.initialElapsedSeconds;

  const [isPlaying, setIsPlaying] = useState(false);
  const [ytReady, setYtReady] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(initialChapterOffset);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [quality, setQuality] = useState<'1080p HD' | '720p' | '480p'>('1080p HD');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [shareCopied, setShareCopied] = useState(false);
  const [isTheater, setIsTheater] = useState(false);
  const [antiCheatNotice, setAntiCheatNotice] = useState<string | null>(null);

  const playbackRate = SPEED_OPTIONS[speedIndex];
  const latestOffsetRef = useRef(elapsedSeconds);
  latestOffsetRef.current = elapsedSeconds;

  useEffect(() => {
    const resumeOffset = watchRecord
      ? Math.max(0, Math.min(chapterDuration, watchRecord.lastPositionSeconds - chapterStart))
      : module.initialElapsedSeconds;
    setElapsedSeconds(resumeOffset);
    setIsPlaying(false);
    setAntiCheatNotice(null);
  }, [module.id, chapterStart, chapterDuration, module.initialElapsedSeconds]);

  // Initialize YouTube IFrame Player API cleanly for single video OR playlist
  useEffect(() => {
    let cancelled = false;
    setYtReady(false);

    if (parsedYouTube.kind === 'unconfigured') {
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
      return;
    }

    ensureYouTubeApi().then((loaded) => {
      if (cancelled || !loaded || !window.YT?.Player) return;
      const hostEl = document.getElementById(`yt-slot-${playerWrapperId}`);
      if (!hostEl) return;

      try {
        ytPlayerRef.current?.destroy();
        const playerVars: Record<string, string | number> = {
          enablejsapi: 1,
          origin: window.location.origin,
          rel: 0,
          modestbranding: 1,
          controls: 1,
        };
        if (parsedYouTube.kind === 'playlist' && parsedYouTube.playlistId) {
          playerVars.listType = 'playlist';
          playerVars.list = parsedYouTube.playlistId;
        } else if (parsedYouTube.playlistId) {
          playerVars.list = parsedYouTube.playlistId;
        }

        ytPlayerRef.current = new window.YT.Player(`yt-slot-${playerWrapperId}`, {
          videoId: parsedYouTube.kind === 'video' ? parsedYouTube.videoId : undefined,
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: () => {
              if (cancelled) return;
              setYtReady(true);
              if (parsedYouTube.kind === 'video' && parsedYouTube.startSeconds) {
                ytPlayerRef.current?.seekTo(parsedYouTube.startSeconds, true);
              }
            },
            onStateChange: (ev) => {
              if (cancelled || !window.YT?.PlayerState) return;
              if (ev.data === window.YT.PlayerState.PLAYING) {
                setIsPlaying(true);
              } else if (ev.data === window.YT.PlayerState.PAUSED) {
                setIsPlaying(false);
                onHeartbeat(chapterStart + latestOffsetRef.current, playbackRate);
              } else if (ev.data === window.YT.PlayerState.ENDED) {
                setIsPlaying(false);
                onCompleteLessonBoost();
              }
            },
            onError: () => {
              if (!cancelled) setYtReady(false);
            },
          },
        });
      } catch {
        setYtReady(false);
      }
    });

    return () => {
      cancelled = true;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
    };
  }, [
    parsedYouTube.kind,
    parsedYouTube.videoId,
    parsedYouTube.playlistId,
    parsedYouTube.startSeconds,
    module.id,
    playerWrapperId,
  ]);

  // Real-time 1s timeline tick + 10-second Anti-Cheat Heartbeat
  useEffect(() => {
    if (!isPlaying) return;

    const timerTick = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + Math.round(playbackRate);
        if (next >= chapterDuration) {
          setIsPlaying(false);
          onCompleteLessonBoost();
          return chapterDuration;
        }
        return next;
      });
    }, 1000);

    const heartbeatInterval = window.setInterval(() => {
      const res = onHeartbeat(chapterStart + latestOffsetRef.current, playbackRate);
      if (res.seekBlocked) {
        setAntiCheatNotice('Seek-ahead detected: skip excluded from verified watch-hours.');
      }
    }, 10000);

    return () => {
      window.clearInterval(timerTick);
      window.clearInterval(heartbeatInterval);
    };
  }, [
    isPlaying,
    playbackRate,
    chapterStart,
    chapterDuration,
    onHeartbeat,
    onCompleteLessonBoost,
  ]);

  const togglePlayPause = () => {
    const nextState = !isPlaying;
    setIsPlaying(nextState);
    if (ytReady && ytPlayerRef.current) {
      try {
        if (nextState) {
          ytPlayerRef.current.playVideo();
        } else {
          ytPlayerRef.current.pauseVideo();
          onHeartbeat(chapterStart + latestOffsetRef.current, playbackRate);
        }
      } catch {
        // ignore if player not interactive yet
      }
    } else if (!nextState) {
      onHeartbeat(chapterStart + latestOffsetRef.current, playbackRate);
    }
  };

  const handleScrub = (nextOffset: number) => {
    const clamped = Math.max(0, Math.min(chapterDuration, nextOffset));
    const delta = clamped - elapsedSeconds;
    setElapsedSeconds(clamped);

    if (ytReady && ytPlayerRef.current && parsedYouTube.kind === 'video') {
      try {
        ytPlayerRef.current.seekTo(clamped, true);
      } catch {
        // ignore
      }
    }

    const guard = onHeartbeat(chapterStart + clamped, playbackRate);
    if (guard.seekBlocked && delta > 15) {
      setAntiCheatNotice('Seek-ahead blocked: watch time is only credited for continuous viewing.');
    }
  };

  const handleSpeedCycle = () => {
    const nextIdx = (speedIndex + 1) % SPEED_OPTIONS.length;
    setSpeedIndex(nextIdx);
    const nextRate = SPEED_OPTIONS[nextIdx];
    if (ytReady && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate(nextRate);
      } catch {
        // ignore
      }
    }
  };

  const handleMuteToggle = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (ytReady && ytPlayerRef.current) {
      try {
        if (nextMuted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {
        // ignore
      }
    }
  };

  const progressRatio = Math.min(100, Math.max(0, (elapsedSeconds / chapterDuration) * 100));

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

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {
        setIsTheater((prev) => !prev);
      });
    } else {
      setIsTheater((prev) => !prev);
    }
  };

  const watchSummary = formatWatchHoursSummary(watchedMinutes, totalHours);
  const ytSourceTag =
    parsedYouTube.kind === 'playlist'
      ? `PLAYLIST:${parsedYouTube.playlistId}`
      : parsedYouTube.kind === 'video'
        ? `YT:${parsedYouTube.videoId}`
        : 'ADMIN SLOT READY';

  return (
    <div
      ref={containerRef}
      className={`rounded-xl overflow-hidden border border-slate-200 dark:border-[#232934] bg-[#0B0D11] shadow-sm transition-all ${
        isTheater ? 'ring-1 ring-[#D4AF37]/40' : ''
      }`}
    >
      {/* 16:9 Video Viewport */}
      <div className="relative aspect-video w-full bg-[#111419] select-none overflow-hidden">
        {/* Live YouTube IFrame Player API Slot (visible while playing if loaded) */}
        <div
          className={`absolute inset-0 transition-opacity duration-200 ${
            isPlaying && ytReady && parsedYouTube.kind !== 'unconfigured'
              ? 'opacity-100 z-[3]'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <div id={`yt-slot-${playerWrapperId}`} className="w-full h-full" />
        </div>

        {/* Rich Studio Lesson Stage (Poster when paused + configurable slot when YouTube URL pending) */}
        <div className="absolute inset-0 flex text-[10px] sm:text-xs font-mono text-slate-300">
          {/* Explorer Sidebar */}
          <div className="hidden sm:flex flex-col w-44 bg-[#14171D] border-r border-white/[0.06] pt-12 px-2.5 pb-16 shrink-0">
            <p className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold px-1.5 mb-2">
              Module {module.number} &bull; EduCash
            </p>
            <div className="space-y-1 text-[11px]">
              <div className="px-2 py-1 rounded bg-white/[0.06] text-[#E5C76B] truncate">
                {module.codeFileName}
              </div>
              {module.chapters?.slice(0, 3).map((ch) => (
                <div key={ch.id} className="px-2 py-1 text-slate-400 truncate">
                  {ch.code} {ch.title}
                </div>
              ))}
            </div>
          </div>

          {/* Code Editor + Terminal / Video Slot Info */}
          <div className="flex-1 flex flex-col bg-[#181B22] pt-11 sm:pt-12 pb-16 min-w-0">
            <div className="flex items-center justify-between px-3 py-1.5 bg-[#13161C] border-b border-white/[0.06] gap-2">
              <span className="text-[10px] sm:text-[11px] text-[#E5C76B] truncate">
                {module.codeFileName} &bull; {instructorName}
              </span>
              <span className="text-[9px] sm:text-[10px] text-slate-400 shrink-0">
                {ytSourceTag}
              </span>
            </div>

            <div className="flex-1 px-3 py-2 sm:px-4 sm:py-3 overflow-hidden space-y-0.5 leading-relaxed">
              {module.codeLines.map((line, i) => (
                <div key={`${module.id}-code-${i}`} className="flex items-start gap-3">
                  <span className="w-4 text-right text-slate-600 tabular-nums shrink-0">
                    {i + 1}
                  </span>
                  <span
                    className={`truncate ${
                      line.startsWith('//') || line.startsWith('#')
                        ? 'text-emerald-400/80'
                        : line.includes('import') || line.includes('export')
                          ? 'text-amber-300/90'
                          : 'text-slate-200'
                    }`}
                  >
                    {line || ' '}
                  </span>
                </div>
              ))}

              {parsedYouTube.kind === 'unconfigured' && (
                <div className="mt-2 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-2.5 py-1.5 text-[10px] sm:text-[11px] text-[#F3DC8B] font-sans">
                  {playlistLabel ? `${playlistLabel} — ` : ''}YouTube URL slot ready (Admin can paste video or playlist link in Admin &rarr; Courses &amp; Quizzes).
                </div>
              )}
            </div>

            <div className="hidden sm:block mx-3 mb-2 rounded-lg bg-[#0E1116] border border-white/[0.07] px-3 py-2">
              <div className="flex items-center gap-3 text-[9px] uppercase tracking-wider text-slate-500 mb-1">
                <span>Curriculum</span>
                <span>Study Guide</span>
                <span className="text-[#D4AF37] border-b border-[#D4AF37]">Player Status</span>
              </div>
              {module.terminalLines.slice(0, 2).map((t, idx) => (
                <p key={`${module.id}-term-${idx}`} className="text-[10px] text-slate-300 truncate">
                  $ {t}
                </p>
              ))}
            </div>
          </div>
        </div>

        {/* Top Title + Action Overlay */}
        <div className="absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs sm:text-[15px] font-medium text-white truncate">
              {activeChapterLabel || module.lessonTitle}
            </p>
            <p className="text-[10px] text-slate-300/90 truncate">
              Instructor: {instructorName}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {parsedYouTube.watchUrl && (
              <a
                href={parsedYouTube.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in YouTube"
                className="h-7 sm:h-8 px-2.5 rounded-full bg-black/65 hover:bg-black/85 text-[#F3DC8B] border border-[#D4AF37]/40 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold"
              >
                <ExternalLink className="w-3 h-3" />
                <span className="hidden sm:inline">YouTube</span>
              </a>
            )}

            <button
              type="button"
              onClick={onToggleBookmark}
              aria-label={isBookmarked ? 'Remove from Watch Later' : 'Save to Watch Later'}
              title={isBookmarked ? 'Saved to Watch Later' : 'Watch Later'}
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isBookmarked
                  ? 'bg-[#D4AF37] text-[#0B1016]'
                  : 'bg-black/55 hover:bg-black/80 text-white border border-white/15'
              }`}
            >
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share lesson link"
              title={shareCopied ? 'Link copied' : 'Share lesson'}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              {shareCopied ? (
                <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
              ) : (
                <Forward className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Clickable Stage Center Play/Pause Surface */}
        {(!isPlaying || !ytReady || parsedYouTube.kind === 'unconfigured') && (
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause lesson video' : 'Play lesson video'}
            className="absolute inset-0 z-[2] flex items-center justify-center focus:outline-none cursor-pointer group"
          >
            {!isPlaying && (
              <span className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-black/65 border border-[#D4AF37]/50 text-[#F3DC8B] flex items-center justify-center shadow-lg opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all">
                <Play className="w-4 h-4 sm:w-6 sm:h-6 fill-current ml-0.5" />
              </span>
            )}
          </button>
        )}

        {/* Bottom Scrubber & Controls Overlay */}
        <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-5 pb-2 px-3 sm:px-4">
          <div className="hidden sm:flex items-center justify-between gap-2 mb-1.5 text-[11px] font-medium text-slate-200">
            {antiCheatNotice ? (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <ShieldAlert className="w-3 h-3" />
                <span>{antiCheatNotice}</span>
              </span>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPlaying ? 'bg-[#E16B5C]' : 'bg-[#D25F51]'
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums">
                {courseProgressPercent}% Course Progress &bull; Watch-Hours Tracked
              </span>
            </div>
          </div>

          {/* Interactive Gold Scrubber Track */}
          <div className="relative h-3 flex items-center group">
            <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-[#D4AF37] transition-all duration-150"
                style={{ width: `${progressRatio}%` }}
              />
            </div>
            <div
              className="pointer-events-none absolute w-3 h-3 rounded-full bg-[#E5C76B] shadow border border-[#090B0E] -translate-x-1/2"
              style={{ left: `${progressRatio}%` }}
            />
            <input
              type="range"
              min={0}
              max={chapterDuration}
              value={elapsedSeconds}
              onChange={(e) => handleScrub(Number(e.target.value))}
              aria-label="Lesson playback timeline"
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>

          {/* Player Control Row */}
          <div className="mt-1 flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="p-1 hover:text-[#E5C76B] transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={onNextModule}
                aria-label="Next module lesson"
                title="Next module"
                className="p-1 hover:text-[#E5C76B] transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={handleMuteToggle}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                className="p-1 hover:text-[#E5C76B] transition-colors cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <span className="text-[11px] sm:text-xs font-medium text-slate-200 tabular-nums whitespace-nowrap">
                {formatTimerSeconds(elapsedSeconds)} / {formatTimerSeconds(chapterDuration)}
              </span>

              <button
                type="button"
                onClick={handleSpeedCycle}
                aria-label="Change playback speed"
                className="px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] sm:text-[11px] font-semibold text-white tabular-nums cursor-pointer whitespace-nowrap"
              >
                {playbackRate.toFixed(playbackRate % 1 === 0 ? 1 : 2)}x
              </button>
            </div>

            <div className="relative flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen((o) => !o)}
                aria-label="Video quality settings"
                className="relative p-1 hover:text-[#E5C76B] transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span className="absolute -top-0.5 -right-1 px-0.5 rounded bg-[#C93B2B] text-[7px] font-bold leading-tight text-white">
                  HD
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCaptionsOn((c) => !c)}
                aria-label="Toggle captions and audio clarity"
                aria-pressed={captionsOn}
                className={`hidden sm:inline-flex p-1 transition-colors cursor-pointer ${
                  captionsOn ? 'text-white' : 'text-slate-500'
                }`}
              >
                <Volume2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsTheater((t) => !t)}
                aria-label="Toggle theater view"
                className="p-1 hover:text-[#E5C76B] transition-colors cursor-pointer"
              >
                <Monitor className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="Fullscreen"
                className="p-1 hover:text-[#E5C76B] transition-colors cursor-pointer"
              >
                <Maximize className="w-4 h-4" />
              </button>

              {settingsOpen && (
                <div className="absolute right-0 bottom-9 w-36 rounded-xl bg-[#111419] border border-[#252B36] p-2 shadow-xl z-30 text-xs">
                  <p className="px-2 py-1 text-[10px] text-slate-400 font-semibold">
                    Stream Quality
                  </p>
                  {(['1080p HD', '720p', '480p'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setQuality(q);
                        setSettingsOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between cursor-pointer ${
                        quality === q
                          ? 'bg-[#D4AF37]/15 text-[#F3DC8B]'
                          : 'text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{q}</span>
                      {quality === q && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Watch-Hours Tracked Bar Attached Under Video */}
      <div className="sm:hidden px-3 py-2 bg-[#0F1217] border-t border-[#1E232B] flex items-center gap-1.5 text-[11px] text-slate-300">
        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="tabular-nums whitespace-nowrap">
          Watch-Hours Tracked &bull; {watchSummary} ({courseProgressPercent}% Complete)
        </span>
      </div>
    </div>
  );
};
