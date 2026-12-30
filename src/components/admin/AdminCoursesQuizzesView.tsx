import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  FileText,
  FolderPlus,
  GraduationCap,
  Link2,
  ListChecks,
  Megaphone,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { HubResourceItem, ResourceCategory } from '../../services/educashRealtime';
import { formatWholeRupees, type TierId } from '../../utils/affiliateEngine';
import {
  tierNumberToId,
  type AdminCourseRecord,
  type AdminGlobalSettings,
  type BrandAdPlacement,
  type BrandAdType,
  type BrandCampaignRecord,
  type BrandCampaignStatus,
} from '../../utils/adminWorkspace';
import { isSafeExternalHttpUrl } from '../../utils/authValidation';
import {
  COURSE_WORKSPACES,
  parseYouTubeSource,
  resolveModuleVideoSource,
} from '../../utils/learningWorkspace';

interface AdminCoursesQuizzesViewProps {
  courses: AdminCourseRecord[];
  campaigns: BrandCampaignRecord[];
  settings: AdminGlobalSettings;
  kpis: {
    activeCoursesCount: number;
    totalCoursesCount: number;
    totalQuizSessions: number;
    activeCampaignsCount: number;
    totalCampaignEarningsInr: number;
  };
  searchQuery: string;
  onSaveCourse: (params: {
    id?: string;
    title: string;
    tierNumber: 1 | 2 | 3 | 4 | 5;
    minTierId: TierId;
    modulesCount: number;
    videosCount: number;
    published: boolean;
    aiQuizEnabled: boolean;
    aiQuizSessionsCount?: number;
    modulesSummary?: string[];
  }) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
  onSaveCampaign: (params: {
    id?: string;
    partnerName: string;
    badgeLabel: string;
    adType: BrandAdType;
    placement: BrandAdPlacement;
    clickRate: number;
    earningsInr: number;
    targetUrl: string;
    status: BrandCampaignStatus;
    accentColor?: string;
  }) => Promise<void>;
  onDeleteCampaign: (campaignId: string) => Promise<void>;
  onToggleGlobalAiQuiz: (enabled: boolean) => Promise<void>;
  onGenerateAiQuiz: (params: { courseTitle: string; modules: string[] }) => Promise<{
    source: string;
    questions: { question: string; options: string[]; correctIndex: number; explanation: string }[];
  }>;
  resources: HubResourceItem[];
  onSaveResource: (params: {
    id?: string;
    slotKey: string;
    category: ResourceCategory;
    courseId?: string;
    moduleId?: string;
    moduleTitle?: string;
    title: string;
    description?: string;
    kind: 'pdf' | 'banner' | 'swipe' | 'link' | 'video';
    filename?: string;
    url?: string;
    sections?: string[];
    published: boolean;
  }) => Promise<void>;
  onDeleteResource: (resourceId: string) => Promise<void>;
}

const COURSE_MODULE_OPTIONS = Object.values(COURSE_WORKSPACES).flatMap((spec) =>
  spec.modules.map((mod) => ({
    key: `${spec.courseId}::${mod.id}`,
    courseId: spec.courseId,
    courseTitle: spec.shortTitle,
    moduleId: mod.id,
    moduleTitle: mod.title,
    label: `${spec.shortTitle} — ${mod.title}`,
  })),
);

export const AdminCoursesQuizzesView: React.FC<AdminCoursesQuizzesViewProps> = ({
  courses,
  campaigns,
  settings,
  kpis,
  searchQuery,
  onSaveCourse,
  onDeleteCourse,
  onSaveCampaign,
  onDeleteCampaign,
  onToggleGlobalAiQuiz,
  onGenerateAiQuiz,
  resources,
  onSaveResource,
  onDeleteResource,
}) => {
  const [tierFilter, setTierFilter] = useState<'ALL' | 1 | 2 | 3 | 4 | 5>('ALL');
  const [localCourseSearch, setLocalCourseSearch] = useState('');

  // Course Editor Modal
  const [editingCourse, setEditingCourse] = useState<{
    id?: string;
    title: string;
    tierNumber: 1 | 2 | 3 | 4 | 5;
    modulesCount: number;
    videosCount: number;
    published: boolean;
    aiQuizEnabled: boolean;
    aiQuizSessionsCount: number;
    modulesText: string;
  } | null>(null);
  const [modulesModalCourse, setModulesModalCourse] = useState<AdminCourseRecord | null>(null);
  const [modulesTextDraft, setModulesTextDraft] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);

  // Campaign Modal
  const [editingCampaign, setEditingCampaign] = useState<{
    id?: string;
    partnerName: string;
    badgeLabel: string;
    adType: BrandAdType;
    placement: BrandAdPlacement;
    clickRate: number;
    earningsInr: number;
    targetUrl: string;
    status: BrandCampaignStatus;
    accentColor: string;
  } | null>(null);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);

  // AI Quiz Preview Modal
  const [quizPreviewLoading, setQuizPreviewLoading] = useState(false);
  const [quizPreviewError, setQuizPreviewError] = useState<string | null>(null);
  const [quizPreviewData, setQuizPreviewData] = useState<{
    courseTitle: string;
    source: string;
    questions: { question: string; options: string[]; correctIndex: number; explanation: string }[];
  } | null>(null);

  // Course Resources Hub Form State
  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);
  const [resTitle, setResTitle] = useState('');
  const [resType, setResType] = useState<'pdf' | 'link' | 'video'>('pdf');
  const [resUrl, setResUrl] = useState('');
  const [resModuleKey, setResModuleKey] = useState<string>(
    COURSE_MODULE_OPTIONS[0]?.key ?? 'ai-content::ai-mod-1',
  );
  const [resError, setResError] = useState<string | null>(null);
  const [resFeedback, setResFeedback] = useState<string | null>(null);
  const [savingResource, setSavingResource] = useState(false);

  // Admin Module YouTube Video / Playlist URL Editor State
  const [videoCourseId, setVideoCourseId] = useState<string>('ai-content');
  const [videoDrafts, setVideoDrafts] = useState<Record<string, string>>({});
  const [savingVideoModId, setSavingVideoModId] = useState<string | null>(null);
  const [videoFeedback, setVideoFeedback] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const activeVideoCourse = COURSE_WORKSPACES[videoCourseId] ?? COURSE_WORKSPACES['ai-content'];

  const courseModuleResources = useMemo(
    () => resources.filter((r) => r.category === 'course_resource'),
    [resources],
  );

  const findModuleVideoOverride = (courseId: string, moduleId: string) =>
    resources.find(
      (r) =>
        r.category === 'course_resource' &&
        r.kind === 'video' &&
        r.courseId === courseId &&
        r.moduleId === moduleId &&
        r.slotKey.startsWith('module_video__'),
    );

  const handleSaveModuleYouTubeUrl = async (courseId: string, moduleId: string, moduleTitle: string) => {
    setVideoError(null);
    setVideoFeedback(null);
    const existing = findModuleVideoOverride(courseId, moduleId);
    const fallbackUrl = resolveModuleVideoSource({
      courseId,
      moduleId,
      hubResources: resources,
    });
    const rawUrl = (videoDrafts[moduleId] ?? existing?.url ?? fallbackUrl).trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      setVideoError(`Enter a valid YouTube URL (https://...) for ${moduleTitle}.`);
      return;
    }
    const parsed = parseYouTubeSource(rawUrl);
    if (parsed.kind === 'unconfigured') {
      setVideoError(
        `URL for ${moduleTitle} must be a valid YouTube video (watch?v=... / youtu.be/...) or playlist (playlist?list=...).`,
      );
      return;
    }

    setSavingVideoModId(moduleId);
    try {
      await onSaveResource({
        id: existing?.id,
        slotKey: `module_video__${courseId}__${moduleId}`.slice(0, 64),
        category: 'course_resource',
        courseId,
        moduleId,
        moduleTitle: moduleTitle.slice(0, 140),
        title: `${moduleTitle.slice(0, 110)} — YouTube Link`,
        description: `${COURSE_WORKSPACES[courseId]?.shortTitle ?? courseId} • ${
          parsed.kind === 'playlist' ? 'YouTube Playlist' : 'YouTube Video'
        }`,
        kind: 'video',
        url: rawUrl,
        published: true,
      });
      setVideoFeedback(
        `Saved ${parsed.kind === 'playlist' ? 'YouTube Playlist' : 'YouTube Video'} for "${moduleTitle}". Student players updated immediately.`,
      );
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to save YouTube URL.');
    } finally {
      setSavingVideoModId(null);
    }
  };

  const resetResourceForm = () => {
    setEditingResourceId(null);
    setResTitle('');
    setResType('pdf');
    setResUrl('');
    setResModuleKey(COURSE_MODULE_OPTIONS[0]?.key ?? 'ai-content::ai-mod-1');
    setResError(null);
  };

  const handleEditResourceClick = (item: HubResourceItem) => {
    setEditingResourceId(item.id);
    setResTitle(item.title);
    setResType(item.kind === 'video' ? 'video' : item.kind === 'link' ? 'link' : 'pdf');
    setResUrl(item.url ?? '');
    const matched = COURSE_MODULE_OPTIONS.find(
      (opt) => opt.moduleId === item.moduleId && opt.courseId === item.courseId,
    ) ?? COURSE_MODULE_OPTIONS.find((opt) => opt.courseId === item.courseId);
    if (matched) setResModuleKey(matched.key);
    setResError(null);
    setResFeedback(null);
  };

  const handleSaveCourseResourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResError(null);
    setResFeedback(null);

    const cleanTitle = resTitle.trim();
    if (cleanTitle.length < 2) {
      setResError('Resource title must be at least 2 characters.');
      return;
    }
    const cleanUrl = resUrl.trim();
    if (!isSafeExternalHttpUrl(cleanUrl)) {
      setResError('Enter a valid URL starting with https:// or http://.');
      return;
    }
    const selectedModule =
      COURSE_MODULE_OPTIONS.find((opt) => opt.key === resModuleKey) ?? COURSE_MODULE_OPTIONS[0];
    if (!selectedModule) {
      setResError('Select a target course module.');
      return;
    }

    setSavingResource(true);
    try {
      const slug = cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'resource';
      await onSaveResource({
        id: editingResourceId ?? undefined,
        slotKey: `course_${selectedModule.moduleId}_${slug}`.slice(0, 64),
        category: 'course_resource',
        courseId: selectedModule.courseId,
        moduleId: selectedModule.moduleId,
        moduleTitle: selectedModule.moduleTitle,
        title: cleanTitle,
        description: `${selectedModule.courseTitle} — ${selectedModule.moduleTitle}`,
        kind: resType,
        filename: resType === 'pdf' ? `${slug}.pdf` : `${slug}.txt`,
        url: cleanUrl,
        sections:
          resType === 'pdf'
            ? [
                `${selectedModule.courseTitle} — ${selectedModule.moduleTitle}`,
                `Resource: ${cleanTitle}`,
                `Direct Download / Reference URL: ${cleanUrl}`,
              ]
            : undefined,
        published: true,
      });
      setResFeedback(
        editingResourceId
          ? `Updated "${cleanTitle}" inside ${selectedModule.moduleTitle}.`
          : `Added "${cleanTitle}" to ${selectedModule.moduleTitle}.`,
      );
      resetResourceForm();
    } catch (err) {
      setResError(err instanceof Error ? err.message : 'Unable to save course resource.');
    } finally {
      setSavingResource(false);
    }
  };

  const visibleCourses = useMemo(() => {
    const q = (localCourseSearch || searchQuery).trim().toLowerCase();
    return courses.filter((c) => {
      if (tierFilter !== 'ALL' && c.tierNumber !== tierFilter) return false;
      if (q && !c.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [courses, tierFilter, localCourseSearch, searchQuery]);

  const openNewCourseModal = () => {
    setEditingCourse({
      title: '',
      tierNumber: 1,
      modulesCount: 6,
      videosCount: 24,
      published: true,
      aiQuizEnabled: true,
      aiQuizSessionsCount: 0,
      modulesText: 'Core Foundations\nAudience & Traffic Funnels\nConversion Playbook',
    });
  };

  const openEditCourseModal = (course: AdminCourseRecord) => {
    setEditingCourse({
      id: course.id,
      title: course.title,
      tierNumber: course.tierNumber,
      modulesCount: course.modulesCount,
      videosCount: course.videosCount,
      published: course.published,
      aiQuizEnabled: course.aiQuizEnabled,
      aiQuizSessionsCount: course.aiQuizSessionsCount,
      modulesText: course.modules.map((m) => m.title).join('\n'),
    });
  };

  const handleSaveCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse || editingCourse.title.trim().length < 2) return;
    setSavingCourse(true);
    try {
      const modulesSummary = editingCourse.modulesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await onSaveCourse({
        id: editingCourse.id,
        title: editingCourse.title.trim(),
        tierNumber: editingCourse.tierNumber,
        minTierId: tierNumberToId(editingCourse.tierNumber),
        modulesCount: editingCourse.modulesCount,
        videosCount: editingCourse.videosCount,
        published: editingCourse.published,
        aiQuizEnabled: editingCourse.aiQuizEnabled,
        aiQuizSessionsCount: editingCourse.aiQuizSessionsCount,
        modulesSummary: modulesSummary.length > 0 ? modulesSummary : ['Core Concepts'],
      });
      setEditingCourse(null);
    } finally {
      setSavingCourse(false);
    }
  };

  const handleSaveModulesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modulesModalCourse) return;
    const summary = modulesTextDraft
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    setSavingCourse(true);
    try {
      await onSaveCourse({
        id: modulesModalCourse.id,
        title: modulesModalCourse.title,
        tierNumber: modulesModalCourse.tierNumber,
        minTierId: modulesModalCourse.minTierId,
        modulesCount: Math.max(1, summary.length || modulesModalCourse.modulesCount),
        videosCount: modulesModalCourse.videosCount,
        published: modulesModalCourse.published,
        aiQuizEnabled: modulesModalCourse.aiQuizEnabled,
        aiQuizSessionsCount: modulesModalCourse.aiQuizSessionsCount,
        modulesSummary: summary.length > 0 ? summary : modulesModalCourse.modules.map((m) => m.title),
      });
      setModulesModalCourse(null);
    } finally {
      setSavingCourse(false);
    }
  };

  const openNewCampaignModal = () => {
    setCampaignError(null);
    setEditingCampaign({
      partnerName: '',
      badgeLabel: 'Official Partner',
      adType: 'Banner Ad',
      placement: 'Student Dashboard & Course Sidebar',
      clickRate: 12.0,
      earningsInr: 25000,
      targetUrl: 'https://educash.com',
      status: 'Active',
      accentColor: '#673DE6',
    });
  };

  const handleSaveCampaignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign || editingCampaign.partnerName.trim().length < 2) return;
    const cleanUrl = (editingCampaign.targetUrl.trim() || 'https://educash.com').slice(0, 600);
    if (!isSafeExternalHttpUrl(cleanUrl)) {
      setCampaignError('Sponsor Destination URL must start with https:// or http://.');
      return;
    }
    setCampaignError(null);
    setSavingCampaign(true);
    try {
      await onSaveCampaign({
        ...editingCampaign,
        partnerName: editingCampaign.partnerName.trim(),
        badgeLabel: editingCampaign.badgeLabel.trim() || 'Partner',
        targetUrl: cleanUrl,
      });
      setEditingCampaign(null);
    } catch (err) {
      setCampaignError(err instanceof Error ? err.message : 'Unable to save campaign.');
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleRunAiQuizPreview = async (course?: AdminCourseRecord) => {
    const target = course || courses[0];
    if (!target) return;
    setQuizPreviewLoading(true);
    setQuizPreviewError(null);
    try {
      const result = await onGenerateAiQuiz({
        courseTitle: target.title,
        modules: target.modules.map((m) => m.title),
      });
      setQuizPreviewData({
        courseTitle: target.title,
        source: result.source,
        questions: result.questions,
      });
    } catch (err) {
      setQuizPreviewError(err instanceof Error ? err.message : 'Unable to generate quiz.');
    } finally {
      setQuizPreviewLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top 3 Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex items-center gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#C9A227] shrink-0">
            <GraduationCap className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-600">Total Active Courses</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">
              {kpis.activeCoursesCount} Courses
            </p>
            <p className="text-[11px] text-slate-500">
              Across Tier 1 to Tier 5 ({kpis.totalCoursesCount} total)
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex items-center gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#C9A227] shrink-0">
            <ListChecks className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-600">AI Quiz Practice Sessions</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">
              {kpis.totalQuizSessions.toLocaleString('en-IN')} Sessions
            </p>
            <p className="text-[11px] text-slate-500">AI Automated Generation</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex items-center gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
            <Megaphone className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-600">Active Brand Ad Campaigns</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">
              {kpis.activeCampaignsCount} Promoted Brands
            </p>
            <p className="text-[11px] text-slate-600 font-medium">
              Revenue: {formatWholeRupees(kpis.totalCampaignEarningsInr)}
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Course Management & Module Updates + AI Quiz Engine */}
        <section className="xl:col-span-6 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-bold text-slate-900">
                Course Management &amp; Module Updates
              </h2>
              <button
                type="button"
                onClick={openNewCourseModal}
                className="h-9 px-3.5 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Course</span>
              </button>
            </div>

            {/* Tier Filter + Search */}
            <div className="mt-3.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="text-slate-500 mr-0.5 whitespace-nowrap">Filter by:</span>
                {(['ALL', 1, 2, 3, 4, 5] as const).map((tierVal) => (
                  <button
                    key={String(tierVal)}
                    type="button"
                    onClick={() => setTierFilter(tierVal)}
                    className={`px-2 py-1 rounded-md font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      tierFilter === tierVal
                        ? 'bg-[#C9A227] text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tierVal === 'ALL' ? 'All' : `Tier ${tierVal}`}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-36 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={localCourseSearch}
                  onChange={(e) => setLocalCourseSearch(e.target.value)}
                  placeholder="Search"
                  aria-label="Search courses"
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-[#F8F9FB] text-xs text-slate-800 focus:outline-none focus:border-[#C9A227]"
                />
              </div>
            </div>

            {/* Course List Cards */}
            <div className="mt-4 space-y-3">
              {visibleCourses.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
                  No courses match your filter.
                </div>
              ) : (
                visibleCourses.map((course) => (
                  <div
                    key={course.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 hover:border-[#C9A227]/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[13px] font-bold text-slate-900">
                        {course.title} (Tier {course.tierNumber})
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-semibold ${
                            course.published ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {course.published ? 'Published' : 'Draft'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={course.published}
                          aria-label={`Publish status for ${course.title}`}
                          onClick={() =>
                            void onSaveCourse({
                              id: course.id,
                              title: course.title,
                              tierNumber: course.tierNumber,
                              minTierId: course.minTierId,
                              modulesCount: course.modulesCount,
                              videosCount: course.videosCount,
                              published: !course.published,
                              aiQuizEnabled: course.aiQuizEnabled,
                              aiQuizSessionsCount: course.aiQuizSessionsCount,
                              modulesSummary: course.modules.map((m) => m.title),
                            })
                          }
                          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                            course.published ? 'bg-[#C9A227]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                              course.published ? 'translate-x-5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-[11px] text-slate-600 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                          {course.modulesCount} Modules
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Video className="w-3.5 h-3.5 text-slate-400" />
                          {course.videosCount} Videos
                        </span>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCourseModal(course)}
                          className="h-7 px-2 rounded-md border border-slate-300 hover:border-[#C9A227] text-[11px] font-medium text-slate-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Update Course</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setModulesModalCourse(course);
                            setModulesTextDraft(course.modules.map((m) => m.title).join('\n'));
                          }}
                          className="h-7 px-2 rounded-md border border-slate-300 hover:border-[#C9A227] text-[11px] font-medium text-slate-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <ListChecks className="w-3 h-3" />
                          <span>Manage Modules</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteCourse(course.id)}
                          aria-label={`Delete ${course.title}`}
                          className="h-7 px-2 rounded-md border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-[11px] font-medium text-rose-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bottom AI Automated Quiz Engine Card */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-[#C9A227] text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <span className="text-[13px] font-bold text-slate-900">
                    AI Automated Quiz Engine
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-slate-700">Auto-Generate Quizzes</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.aiAutoQuizEnabled}
                    aria-label="Toggle Auto-Generate Quizzes"
                    onClick={() => void onToggleGlobalAiQuiz(!settings.aiAutoQuizEnabled)}
                    className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                      settings.aiAutoQuizEnabled ? 'bg-[#C9A227]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                        settings.aiAutoQuizEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 max-w-md">
                  <span
                    className={`font-semibold ${
                      settings.aiAutoQuizEnabled ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    Status: {settings.aiAutoQuizEnabled ? 'Fully Active' : 'Paused'}.
                  </span>{' '}
                  AI automatically generates practice quizzes for learners based on course modules.
                </p>
                <button
                  type="button"
                  disabled={quizPreviewLoading || courses.length === 0}
                  onClick={() => void handleRunAiQuizPreview()}
                  className="px-3 py-1.5 rounded-lg border border-[#C9A227] text-[#8A680E] hover:bg-amber-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {quizPreviewLoading ? 'Generating...' : 'Preview AI Quiz'}
                </button>
              </div>
              {quizPreviewError && (
                <p className="mt-2 text-xs text-rose-600 font-medium">{quizPreviewError}</p>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Brand Advertisement Tool (Promotions & Ad Space) */}
        <section className="xl:col-span-6 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
            <h2 className="text-[14px] font-bold text-slate-900">
              Brand Advertisement Tool (Promotions &amp; Ad Space)
            </h2>
            <button
              type="button"
              onClick={openNewCampaignModal}
              className="h-8 px-3 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Brand Campaign</span>
            </button>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Manage promotional banners, brand partnerships, and sponsor links embedded in user
            student portals.
          </p>

          <div className="mt-4 space-y-3">
            {campaigns.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
                No brand campaigns configured yet.
              </div>
            ) : (
              campaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#C9A227]/60 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Brand Mini Ad Banner Preview */}
                    <div
                      className="w-20 h-16 rounded-lg p-2 text-white flex flex-col justify-between shrink-0 shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${camp.accentColor || '#1E293B'}, #0F172A)`,
                      }}
                    >
                      <span className="text-[8px] font-bold uppercase tracking-wider text-white/80 leading-tight line-clamp-1">
                        {camp.badgeLabel}
                      </span>
                      <span className="text-[10px] font-bold leading-tight line-clamp-2">
                        {camp.partnerName.replace(/^Partner \d+:\s*/i, '')}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-[13px] font-bold text-slate-900 leading-snug">
                        {camp.partnerName}
                      </h3>
                      <p className="text-[11px] font-medium text-slate-600">{camp.adType}</p>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Placed on: {camp.placement}
                      </p>
                      <div className="mt-1.5 flex items-center gap-5 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 block">Click Rate:</span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {camp.clickRate.toFixed(1)}%
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Earnings:</span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatWholeRupees(camp.earningsInr)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Campaign Controls */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    {camp.status === 'Pending Approval' ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void onSaveCampaign({
                              id: camp.id,
                              partnerName: camp.partnerName,
                              badgeLabel: camp.badgeLabel,
                              adType: camp.adType,
                              placement: camp.placement,
                              clickRate: camp.clickRate,
                              earningsInr: camp.earningsInr,
                              targetUrl: camp.targetUrl,
                              status: 'Active',
                              accentColor: camp.accentColor,
                            })
                          }
                          className="h-7 px-3 rounded-md border border-slate-300 hover:border-[#C9A227] hover:bg-amber-50 text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Review &amp; Live</span>
                        </button>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-500 block">Status:</span>
                          <span className="text-xs font-bold text-slate-800">Pending Approval</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCampaign({
                                id: camp.id,
                                partnerName: camp.partnerName,
                                badgeLabel: camp.badgeLabel,
                                adType: camp.adType,
                                placement: camp.placement,
                                clickRate: camp.clickRate,
                                earningsInr: camp.earningsInr,
                                targetUrl: camp.targetUrl,
                                status: camp.status,
                                accentColor: camp.accentColor,
                              })
                            }
                            className="h-7 px-2.5 rounded-md border border-slate-300 hover:border-[#C9A227] text-[11px] font-medium text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Campaign</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteCampaign(camp.id)}
                            aria-label={`Delete ${camp.partnerName}`}
                            className="h-7 px-2 rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void onSaveCampaign({
                              id: camp.id,
                              partnerName: camp.partnerName,
                              badgeLabel: camp.badgeLabel,
                              adType: camp.adType,
                              placement: camp.placement,
                              clickRate: camp.clickRate,
                              earningsInr: camp.earningsInr,
                              targetUrl: camp.targetUrl,
                              status: camp.status === 'Active' ? 'Paused' : 'Active',
                              accentColor: camp.accentColor,
                            })
                          }
                          className={`h-7 px-3 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            camp.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>{camp.status}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* No-Code Module YouTube Video & Playlist URL Manager */}
      <section
        aria-label="Module YouTube Video Link Manager"
        className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/80 text-[#C9A227] flex items-center justify-center shrink-0">
              <Video className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-slate-900">
                Module YouTube Video &amp; Playlist URLs (Live No-Code Editor)
              </h2>
              <p className="text-xs text-slate-500">
                Paste or swap YouTube video or playlist URLs per module — changes sync instantly to every student&apos;s video player.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-[#8A680E]">
            Instructor: {activeVideoCourse.instructorName}
          </span>
        </div>

        {/* Course Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {Object.values(COURSE_WORKSPACES).map((spec) => {
            const active = spec.courseId === activeVideoCourse.courseId;
            return (
              <button
                key={spec.courseId}
                type="button"
                onClick={() => {
                  setVideoCourseId(spec.courseId);
                  setVideoError(null);
                  setVideoFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C9A227] border-[#C9A227] text-white'
                    : 'bg-[#F8F9FB] border-slate-200 text-slate-700 hover:border-[#C9A227]'
                }`}
              >
                {spec.shortTitle}
              </button>
            );
          })}
        </div>

        {videoError && (
          <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
            {videoError}
          </p>
        )}
        {videoFeedback && (
          <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-700">
            {videoFeedback}
          </p>
        )}

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {activeVideoCourse.modules.map((mod) => {
            const override = findModuleVideoOverride(activeVideoCourse.courseId, mod.id);
            const currentResolved = resolveModuleVideoSource({
              courseId: activeVideoCourse.courseId,
              moduleId: mod.id,
              hubResources: resources,
            });
            const draftValue = videoDrafts[mod.id] ?? override?.url ?? currentResolved;
            const parsedStatus = parseYouTubeSource(draftValue);

            return (
              <div
                key={`yt-mgr-${activeVideoCourse.courseId}-${mod.id}`}
                className="p-3.5 bg-white hover:bg-slate-50/70 flex flex-col lg:flex-row lg:items-center gap-3"
              >
                <div className="lg:w-[36%] min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{mod.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span>Drive: {mod.driveFolderLabel || activeVideoCourse.driveFolderLabel}</span>
                    <span>&bull;</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                        parsedStatus.kind === 'playlist'
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          : parsedStatus.kind === 'video'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {parsedStatus.kind === 'playlist'
                        ? 'YouTube Playlist'
                        : parsedStatus.kind === 'video'
                          ? 'YouTube Video'
                          : 'Awaiting URL'}
                    </span>
                    {override && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        Admin Override Active
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="url"
                    value={draftValue}
                    onChange={(e) =>
                      setVideoDrafts((prev) => ({ ...prev, [mod.id]: e.target.value }))
                    }
                    aria-label={`YouTube URL for ${mod.title}`}
                    placeholder="https://www.youtube.com/watch?v=... or playlist?list=..."
                    className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={savingVideoModId === mod.id}
                      onClick={() =>
                        void handleSaveModuleYouTubeUrl(
                          activeVideoCourse.courseId,
                          mod.id,
                          mod.title,
                        )
                      }
                      className="h-9 px-3.5 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingVideoModId === mod.id ? 'Saving...' : 'Save URL'}
                    </button>
                    {override && (
                      <button
                        type="button"
                        onClick={() => {
                          setVideoDrafts((prev) => {
                            const next = { ...prev };
                            delete next[mod.id];
                            return next;
                          });
                          void onDeleteResource(override.id);
                          setVideoFeedback(`Reverted "${mod.breadcrumbLabel}" to default link.`);
                        }}
                        className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Course Resources Hub Manager (Add / Edit / Delete Module Study Materials, PDFs, Links & Videos) */}
      <section
        aria-label="Course Resources Hub Manager"
        className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/80 text-[#C9A227] flex items-center justify-center shrink-0">
              <FolderPlus className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-slate-900">
                Course Resources Hub (Module Materials, PDFs &amp; Videos)
              </h2>
              <p className="text-xs text-slate-500">
                Attach PDFs, templates, reference links, or walkthrough videos directly inside any course module.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {courseModuleResources.length} Published Resource{courseModuleResources.length === 1 ? '' : 's'}
          </span>
        </div>

        <form
          onSubmit={(e) => void handleSaveCourseResourceSubmit(e)}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-[#F8F9FB] border border-slate-200/80 items-end"
        >
          <div className="md:col-span-3">
            <label htmlFor="admin-res-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Resource Title
            </label>
            <input
              id="admin-res-title"
              type="text"
              required
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              placeholder="e.g. Module 1 Figma Template Kit"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="admin-res-type" className="block text-xs font-semibold text-slate-700 mb-1">
              Type
            </label>
            <select
              id="admin-res-type"
              value={resType}
              onChange={(e) => setResType(e.target.value as 'pdf' | 'link' | 'video')}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
            >
              <option value="pdf">PDF</option>
              <option value="link">Link</option>
              <option value="video">Video</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="admin-res-url" className="block text-xs font-semibold text-slate-700 mb-1">
              Resource URL (https://)
            </label>
            <input
              id="admin-res-url"
              type="url"
              required
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="admin-res-module" className="block text-xs font-semibold text-slate-700 mb-1">
              Course Module
            </label>
            <select
              id="admin-res-module"
              value={resModuleKey}
              onChange={(e) => setResModuleKey(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
            >
              {COURSE_MODULE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              {resError && <p className="text-xs font-medium text-rose-600">{resError}</p>}
              {resFeedback && <p className="text-xs font-medium text-emerald-700">{resFeedback}</p>}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              {editingResourceId && (
                <button
                  type="button"
                  onClick={resetResourceForm}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={savingResource}
                className="h-9 px-4 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {savingResource
                    ? 'Saving...'
                    : editingResourceId
                      ? 'Update Module Resource'
                      : 'Add Module Resource'}
                </span>
              </button>
            </div>
          </div>
        </form>

        {courseModuleResources.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
            No custom module resources added yet. Use the form above to attach PDFs, templates, links, or videos to any course module.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {courseModuleResources.map((item) => {
              const safeHref = item.url && isSafeExternalHttpUrl(item.url) ? item.url : null;
              const courseSpec = item.courseId ? COURSE_WORKSPACES[item.courseId] : undefined;
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/70 text-[#9E7B16] flex items-center justify-center shrink-0">
                      {item.kind === 'video' ? (
                        <Video className="w-4 h-4" />
                      ) : item.kind === 'link' ? (
                        <Link2 className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-slate-900">{item.title}</p>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                          {item.kind}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {courseSpec ? `${courseSpec.shortTitle} • ` : ''}
                        {item.moduleTitle || item.description || 'All Modules'}
                      </p>
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#9E7B16] hover:underline break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>{safeHref}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditResourceClick(item)}
                      aria-label={`Edit resource ${item.title}`}
                      className="h-7 px-2.5 rounded-md border border-slate-300 hover:border-[#C9A227] text-[11px] font-medium text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteResource(item.id)}
                      aria-label={`Delete resource ${item.title}`}
                      className="h-7 px-2.5 rounded-md border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-[11px] font-medium text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal: Create/Edit Course */}
      {editingCourse && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-editor-title"
        >
          <form
            onSubmit={(e) => void handleSaveCourseSubmit(e)}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 id="course-editor-title" className="text-base font-bold text-slate-900">
                {editingCourse.id ? 'Update Course' : 'Add New Course'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCourse(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Course Title</label>
              <input
                type="text"
                required
                value={editingCourse.title}
                onChange={(e) => setEditingCourse({ ...editingCourse, title: e.target.value })}
                placeholder="Course 4: Reels & Creator Monetization"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tier</label>
                <select
                  value={editingCourse.tierNumber}
                  onChange={(e) =>
                    setEditingCourse({
                      ...editingCourse,
                      tierNumber: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                    })
                  }
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value={1}>Tier 1</option>
                  <option value={2}>Tier 2</option>
                  <option value={3}>Tier 3</option>
                  <option value={4}>Tier 4</option>
                  <option value={5}>Tier 5</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Modules</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={editingCourse.modulesCount}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, modulesCount: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Videos</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={editingCourse.videosCount}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, videosCount: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Module Topics (one per line)
              </label>
              <textarea
                rows={4}
                value={editingCourse.modulesText}
                onChange={(e) => setEditingCourse({ ...editingCourse, modulesText: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCourse.published}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, published: e.target.checked })
                  }
                />
                <span>Published to Learners</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCourse.aiQuizEnabled}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, aiQuizEnabled: e.target.checked })
                  }
                />
                <span>Enable AI Practice Quizzes</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCourse(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCourse}
                className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer"
              >
                {savingCourse ? 'Saving...' : 'Save Course'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Manage Modules */}
      {modulesModalCourse && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-modules-title"
        >
          <form
            onSubmit={(e) => void handleSaveModulesSubmit(e)}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 id="manage-modules-title" className="text-base font-bold text-slate-900">
                Manage Modules: {modulesModalCourse.title}
              </h3>
              <button
                type="button"
                onClick={() => setModulesModalCourse(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={6}
              value={modulesTextDraft}
              onChange={(e) => setModulesTextDraft(e.target.value)}
              placeholder="One module per line"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModulesModalCourse(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCourse}
                className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer"
              >
                Save Modules
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create/Edit Brand Campaign */}
      {editingCampaign && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="campaign-editor-title"
        >
          <form
            onSubmit={(e) => void handleSaveCampaignSubmit(e)}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 id="campaign-editor-title" className="text-base font-bold text-slate-900">
                {editingCampaign.id ? 'Edit Brand Campaign' : 'Create Brand Campaign'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Partner / Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={editingCampaign.partnerName}
                  onChange={(e) =>
                    setEditingCampaign({ ...editingCampaign, partnerName: e.target.value })
                  }
                  placeholder="e.g. Zoho Books Affiliate"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Badge Label
                </label>
                <input
                  type="text"
                  required
                  value={editingCampaign.badgeLabel}
                  onChange={(e) =>
                    setEditingCampaign({ ...editingCampaign, badgeLabel: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ad Type</label>
                <select
                  value={editingCampaign.adType}
                  onChange={(e) =>
                    setEditingCampaign({
                      ...editingCampaign,
                      adType: e.target.value as BrandAdType,
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value="Banner Ad">Banner Ad</option>
                  <option value="Text & Video Ad">Text &amp; Video Ad</option>
                  <option value="Sidebar Banner">Sidebar Banner</option>
                  <option value="Sponsored Link">Sponsored Link</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Placement</label>
                <select
                  value={editingCampaign.placement}
                  onChange={(e) =>
                    setEditingCampaign({
                      ...editingCampaign,
                      placement: e.target.value as BrandAdPlacement,
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value="Student Dashboard & Course Sidebar">
                    Student Dashboard &amp; Course Sidebar
                  </option>
                  <option value="Payout Page & Affiliate Toolkit">
                    Payout Page &amp; Affiliate Toolkit
                  </option>
                  <option value="Creative Toolkit Tab">Creative Toolkit Tab</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Click Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={editingCampaign.clickRate}
                  onChange={(e) =>
                    setEditingCampaign({ ...editingCampaign, clickRate: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Earnings (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingCampaign.earningsInr}
                  onChange={(e) =>
                    setEditingCampaign({ ...editingCampaign, earningsInr: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={editingCampaign.status}
                  onChange={(e) =>
                    setEditingCampaign({
                      ...editingCampaign,
                      status: e.target.value as BrandCampaignStatus,
                    })
                  }
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value="Active">Active</option>
                  <option value="Pending Approval">Pending Approval</option>
                  <option value="Paused">Paused</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sponsor Destination URL
              </label>
              <input
                type="url"
                required
                value={editingCampaign.targetUrl}
                onChange={(e) => {
                  setCampaignError(null);
                  setEditingCampaign({ ...editingCampaign, targetUrl: e.target.value });
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
              />
            </div>

            {campaignError && (
              <p className="text-xs text-rose-600 font-medium">{campaignError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCampaign}
                className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer"
              >
                {savingCampaign ? 'Saving...' : 'Save Campaign'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: AI Quiz Preview */}
      {quizPreviewData && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-quiz-preview-title"
        >
          <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 id="ai-quiz-preview-title" className="text-base font-bold text-slate-900">
                  AI Practice Quiz Preview
                </h3>
                <p className="text-xs text-slate-500">
                  {quizPreviewData.courseTitle} &bull; Engine: {quizPreviewData.source}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuizPreviewData(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              {quizPreviewData.questions.map((q, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-[#F8F9FB] border border-slate-200">
                  <p className="text-xs font-bold text-slate-900">
                    Q{idx + 1}. {q.question}
                  </p>
                  <ul className="mt-2 space-y-1 text-xs">
                    {q.options.map((opt, optIdx) => (
                      <li
                        key={optIdx}
                        className={`px-2.5 py-1.5 rounded-md border ${
                          optIdx === q.correctIndex
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {opt}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] text-slate-500">{q.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
