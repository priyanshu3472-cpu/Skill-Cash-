import React from 'react';
import { EduCashLogo } from './EduCashLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  onOpenLegalNotice: (topic: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenLegalNotice }) => {
  const links = ['About Us', 'Contact Us', 'Legal Policies', 'Terms & Conditions'];

  return (
    <footer className="border-t border-white/[0.07] bg-[#070a08] py-8 sm:py-10">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center gap-4">
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3 gap-y-1.5 text-[11px] sm:text-xs text-slate-400">
          {links.map((label, idx) => (
            <React.Fragment key={label}>
              <button
                type="button"
                onClick={() => onOpenLegalNotice(label)}
                className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {label}
              </button>
              {idx < links.length - 1 && (
                <span className="text-slate-600" aria-hidden="true">
                  &bull;
                </span>
              )}
            </React.Fragment>
          ))}
          <PWAInstallButton variant="footer" />
        </nav>

        <EduCashLogo size="sm" />

        <p className="text-[11px] text-slate-500">EduCash &copy; 2026</p>
      </div>
    </footer>
  );
};
