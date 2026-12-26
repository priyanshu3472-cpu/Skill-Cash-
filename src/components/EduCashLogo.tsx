import React from 'react';

interface EduCashLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const EduCashLogo: React.FC<EduCashLogoProps> = ({ size = 'md' }) => {
  const iconDims = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-8 h-8' : 'w-7 h-7';
  const textDims = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={iconDims}
        aria-hidden="true"
      >
        <path
          d="M18 3L31 10.5V25.5L18 33L5 25.5V10.5L18 3Z"
          fill="#0d2818"
          stroke="#22c55e"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 21.5L15.5 16.5L19.5 19.5L26 12.5"
          stroke="#4ade80"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21.5 12.5H26V17"
          stroke="#4ade80"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11 25.5H25"
          stroke="#22c55e"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span className={`font-bold tracking-tight ${textDims}`}>
        <span className="text-white">Edu</span>
        <span className="text-[#22c55e]">Cash</span>
      </span>
    </span>
  );
};
