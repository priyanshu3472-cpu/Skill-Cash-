import React from 'react';
import { Code2, Gem, Handshake, Megaphone } from 'lucide-react';
import type { DashboardCourse } from '../../utils/affiliateEngine';

export const GoldEduCashLogo: React.FC = () => {
  const gradId = React.useId();
  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg viewBox="0 0 36 36" fill="none" className="w-7 h-7 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F3DC8B" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#9A781C" />
          </linearGradient>
        </defs>
        <path
          d="M18 3L30.5 10.2V25.8L18 33L5.5 25.8V10.2L18 3Z"
          fill="#16140E"
          stroke={`url(#${gradId})`}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 13H23.5M12.5 18H21M12.5 23H23.5M12.5 13V23"
          stroke={`url(#${gradId})`}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="text-xl font-bold tracking-tight text-[#D4AF37]"
        style={{ fontFamily: 'var(--font-serif)' }}
      >
        EduCash
      </span>
    </span>
  );
};

export const LearnEarnIllustration: React.FC = () => (
  <svg
    viewBox="0 0 220 150"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-28 h-20 sm:w-48 sm:h-32 lg:w-52 lg:h-36 shrink-0"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="certGold" x1="40" y1="20" x2="180" y2="120" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F7E49E" />
        <stop offset="55%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#9C7A1F" />
      </linearGradient>
    </defs>

    {/* Certificate frame */}
    <rect
      x="52"
      y="22"
      width="126"
      height="86"
      rx="8"
      fill="#0D1420"
      fillOpacity="0.88"
      stroke="url(#certGold)"
      strokeWidth="2"
    />
    <rect
      x="58"
      y="28"
      width="114"
      height="74"
      rx="5"
      stroke="url(#certGold)"
      strokeOpacity="0.45"
      strokeWidth="1"
    />
    {/* Certificate lines */}
    <line x1="74" y1="44" x2="156" y2="44" stroke="#E8CE7B" strokeOpacity="0.85" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="84" y1="56" x2="146" y2="56" stroke="#D4AF37" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="84" y1="65" x2="136" y2="65" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="1.8" strokeLinecap="round" />
    {/* Signature squiggle & mini seal */}
    <path d="M98 86 C104 79, 108 91, 114 83 C118 79, 121 88, 126 84" stroke="#E8CE7B" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="140" cy="83" r="6" stroke="#D4AF37" strokeWidth="1.5" fill="#1E2530" />

    {/* Luxury wallet overlapping bottom-left */}
    <rect
      x="34"
      y="68"
      width="68"
      height="46"
      rx="8"
      fill="#101824"
      stroke="url(#certGold)"
      strokeWidth="2"
    />
    <path d="M40 68 L84 56 C89 55, 93 58, 93 63 V68" fill="#17202E" stroke="url(#certGold)" strokeWidth="1.8" />
    <rect x="74" y="84" width="32" height="14" rx="4" fill="#1B2534" stroke="url(#certGold)" strokeWidth="1.6" />
    <circle cx="82" cy="91" r="2.5" fill="#F3DC8B" />

    {/* Gold Medal + Ribbons overlapping bottom-right */}
    <path d="M164 102 L156 132 L166 125 L172 133 L176 105" fill="#9E7B20" stroke="#F3DC8B" strokeWidth="1.2" />
    <path d="M178 102 L182 133 L188 125 L198 132 L188 102" fill="#B58E29" stroke="#F3DC8B" strokeWidth="1.2" />
    <circle cx="176" cy="94" r="18" fill="url(#certGold)" stroke="#FFF0BA" strokeWidth="1.5" />
    <circle cx="176" cy="94" r="12.5" fill="#1B1914" fillOpacity="0.25" stroke="#FFF0BA" strokeOpacity="0.8" strokeWidth="1.2" />

    {/* Tiny gold sparkles */}
    <path d="M36 42 L38 47 L43 49 L38 51 L36 56 L34 51 L29 49 L34 47 Z" fill="#F3DC8B" />
    <path d="M196 36 L197.5 40 L201.5 41.5 L197.5 43 L196 47 L194.5 43 L190.5 41.5 L194.5 40 Z" fill="#F3DC8B" />
    <path d="M126 119 L127.5 123 L131.5 124.5 L127.5 126 L126 130 L124.5 126 L120.5 124.5 L124.5 123 Z" fill="#D4AF37" />
  </svg>
);

export const CourseLuxuryIcon: React.FC<{
  type: DashboardCourse['iconType'];
  size?: 'sm' | 'md';
}> = ({ type, size = 'md' }) => {
  const iconCls = size === 'sm' ? 'w-5 h-5 text-[#D4AF37]' : 'w-6 h-6 text-[#D4AF37]';

  switch (type) {
    case 'megaphone':
      return <Megaphone className={iconCls} strokeWidth={1.75} />;
    case 'ai':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={iconCls} aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M9 2V6M15 2V6M9 18V22M15 18V22M2 9H6M2 15H6M18 9H22M18 15H22"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <text
            x="12"
            y="14.5"
            textAnchor="middle"
            fill="currentColor"
            fontSize="7"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            AI
          </text>
        </svg>
      );
    case 'figma':
      return <Gem className={iconCls} strokeWidth={1.75} />;
    case 'handshake':
      return <Handshake className={iconCls} strokeWidth={1.75} />;
    case 'code':
      return <Code2 className={iconCls} strokeWidth={1.75} />;
  }
};

export const UserAvatar: React.FC<{ name: string }> = ({ name }) => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div
      className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2B3340] to-[#151A22] border border-[#D4AF37]/45 flex items-center justify-center text-xs font-bold text-[#F3DC8B] shadow-inner shrink-0 select-none"
      aria-hidden="true"
    >
      {initials || 'R'}
    </div>
  );
};
