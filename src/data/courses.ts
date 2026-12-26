export type CourseTheme = 'emerald' | 'violet' | 'amber' | 'crimson' | 'cyan';

export interface FloatingBadge {
  label: string;
  icon: 'target' | 'chart' | 'share' | 'rocket' | 'cpu' | 'video' | 'sparkles' | 'layers' | 'layout' | 'users' | 'zap' | 'check' | 'phone' | 'briefcase' | 'shield' | 'code' | 'server' | 'globe';
  position: 'top-left' | 'bottom-left' | 'top-right' | 'bottom-right';
}

export interface CinematicCourse {
  id: string;
  indexLabel: string;
  title: string;
  backdropText: string;
  packName: string;
  priceLabel: string;
  commissionLabel: string;
  theme: CourseTheme;
  accentHex: string;
  glowRgba: string;
  ringRgba: string;
  iconType: 'megaphone' | 'brain' | 'figma' | 'handshake' | 'code';
  badges: [FloatingBadge, FloatingBadge, FloatingBadge, FloatingBadge];
}

export interface FeaturedCourseItem {
  id: string;
  title: string;
  desktopDesc: string;
  mobileDesc: string;
  iconType: 'megaphone' | 'cpu' | 'code' | 'figma' | 'trending';
  cinematicSlideIndex: number;
}

export const CINEMATIC_COURSES: CinematicCourse[] = [
  {
    id: 'digital-marketing',
    indexLabel: '01',
    title: 'DIGITAL MARKETING',
    backdropText: 'DIGITAL MARKETING',
    packName: 'STARTUP PACK',
    priceLabel: '₹499',
    commissionLabel: '55% COMMISSION',
    theme: 'emerald',
    accentHex: '#22c55e',
    glowRgba: 'rgba(34, 197, 94, 0.34)',
    ringRgba: 'rgba(52, 211, 153, 0.72)',
    iconType: 'megaphone',
    badges: [
      { label: 'Meta Ads Setup', icon: 'target', position: 'top-left' },
      { label: 'OLX Ads Strategy', icon: 'chart', position: 'bottom-left' },
      { label: 'LinkedIn & Insta Outreach', icon: 'share', position: 'top-right' },
      { label: 'Organic Promotion', icon: 'rocket', position: 'bottom-right' },
    ],
  },
  {
    id: 'ai-content-creation',
    indexLabel: '02',
    title: 'AI & CONTENT CREATION',
    backdropText: 'AI & CONTENT CREATION',
    packName: 'STANDARD PACK',
    priceLabel: '₹2,999',
    commissionLabel: '59% COMMISSION',
    theme: 'violet',
    accentHex: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.36)',
    ringRgba: 'rgba(192, 132, 252, 0.72)',
    iconType: 'brain',
    badges: [
      { label: 'AI Content Tools', icon: 'cpu', position: 'top-left' },
      { label: 'Viral Reels & Video Editing', icon: 'video', position: 'bottom-left' },
      { label: 'Prompt Engineering', icon: 'sparkles', position: 'top-right' },
      { label: 'Organic Insta Growth', icon: 'rocket', position: 'bottom-right' },
    ],
  },
  {
    id: 'ui-ux-figma',
    indexLabel: '03',
    title: 'UI/UX DESIGN & FIGMA',
    backdropText: 'UI/UX DESIGN & FIGMA',
    packName: 'CREATOR WAVE',
    priceLabel: '₹5,999',
    commissionLabel: '63% COMMISSION',
    theme: 'amber',
    accentHex: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.34)',
    ringRgba: 'rgba(251, 191, 36, 0.72)',
    iconType: 'figma',
    badges: [
      { label: 'Figma Mastery', icon: 'layers', position: 'top-left' },
      { label: 'App & Web Wireframing', icon: 'layout', position: 'bottom-left' },
      { label: 'Client Portfolio', icon: 'briefcase', position: 'top-right' },
      { label: 'Interactive Prototyping', icon: 'zap', position: 'bottom-right' },
    ],
  },
  {
    id: 'sales-business',
    indexLabel: '04',
    title: 'SALES & BUSINESS',
    backdropText: 'SALES & BUSINESS',
    packName: 'PRO PACK',
    priceLabel: '₹9,999',
    commissionLabel: '67% COMMISSION',
    theme: 'crimson',
    accentHex: '#f43f5e',
    glowRgba: 'rgba(244, 63, 94, 0.34)',
    ringRgba: 'rgba(251, 113, 133, 0.72)',
    iconType: 'handshake',
    badges: [
      { label: 'High-Ticket Closing', icon: 'check', position: 'top-left' },
      { label: 'DM & Call Scripts', icon: 'phone', position: 'bottom-left' },
      { label: 'Lead Generation', icon: 'users', position: 'top-right' },
      { label: 'Negotiation Mastery', icon: 'shield', position: 'bottom-right' },
    ],
  },
  {
    id: 'full-stack-web',
    indexLabel: '05',
    title: 'FULL STACK WEB DEV',
    backdropText: 'FULL STACK WEB DEV',
    packName: 'PREMIUM PACK',
    priceLabel: '₹19,999',
    commissionLabel: '71% COMMISSION',
    theme: 'cyan',
    accentHex: '#06b6d4',
    glowRgba: 'rgba(6, 182, 212, 0.34)',
    ringRgba: 'rgba(34, 211, 238, 0.72)',
    iconType: 'code',
    badges: [
      { label: 'Frontend (React / UI)', icon: 'code', position: 'top-left' },
      { label: 'System Architecture', icon: 'layers', position: 'bottom-left' },
      { label: 'Backend & Databases', icon: 'server', position: 'top-right' },
      { label: 'Live Deployment', icon: 'globe', position: 'bottom-right' },
    ],
  },
];

export const FEATURED_COURSES: FeaturedCourseItem[] = [
  {
    id: 'fc-digital',
    title: 'Digital Marketing & Meta Ads',
    desktopDesc: 'Master paid ads, content funnels, and growth strategy',
    mobileDesc: 'Paid ads, funnels, and organic reach',
    iconType: 'megaphone',
    cinematicSlideIndex: 0,
  },
  {
    id: 'fc-ai',
    title: 'AI & Content Creation',
    desktopDesc: 'Generative AI tools, prompt engineering & video production',
    mobileDesc: 'Generative AI, prompt engineering & video',
    iconType: 'cpu',
    cinematicSlideIndex: 1,
  },
  {
    id: 'fc-web',
    title: 'Full Stack Web Development',
    desktopDesc: 'Frontend, backend, databases, and deployment',
    mobileDesc: 'Frontend, backend, databases & deployment',
    iconType: 'code',
    cinematicSlideIndex: 4,
  },
  {
    id: 'fc-figma',
    title: 'UI/UX Design & Figma',
    desktopDesc: 'User interface design, prototyping & wireframing',
    mobileDesc: 'User interface design, prototyping & wireframes',
    iconType: 'figma',
    cinematicSlideIndex: 2,
  },
  {
    id: 'fc-sales',
    title: 'Sales & Business',
    desktopDesc: 'High-ticket sales, negotiation & entrepreneurial skills',
    mobileDesc: 'High-ticket sales, closing & negotiation',
    iconType: 'trending',
    cinematicSlideIndex: 3,
  },
];
