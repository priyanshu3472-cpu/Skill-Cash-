import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { EduCashLogo } from './EduCashLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  onNavigateAuth: (mode: 'login' | 'signup') => void;
  onScrollToSection: (sectionId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onNavigateAuth, onScrollToSection }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleMobileNav = (sectionId: string) => {
    setMobileMenuOpen(false);
    onScrollToSection(sectionId);
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-[#080c09]/90 backdrop-blur-md border-b border-white/[0.07]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left Zone: Mobile Hamburger + Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              onScrollToSection('hero');
            }}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
            aria-label="EduCash Home"
          >
            <EduCashLogo size="md" />
          </a>
        </div>

        {/* Right Zone: Desktop Links + Auth Actions */}
        <div className="flex items-center gap-6 lg:gap-8 shrink-0">
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#hero"
              onClick={(e) => {
                e.preventDefault();
                onScrollToSection('hero');
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="#courses"
              onClick={(e) => {
                e.preventDefault();
                onScrollToSection('courses');
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Courses
            </a>
            <a
              href="#cinematic-showcase"
              onClick={(e) => {
                e.preventDefault();
                onScrollToSection('cinematic-showcase');
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          <div className="hidden md:block h-5 w-px bg-white/15" aria-hidden="true" />

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton variant="navbar" />
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="px-3 py-1.5 text-sm font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('signup')}
              className="px-4 py-1.5 sm:px-5 sm:py-2 rounded-full md:rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#041409] font-bold text-sm transition-all shadow-[0_0_20px_rgba(34,197,94,0.3)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Up
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/[0.08] bg-[#0b100d] px-4 py-4 space-y-2">
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              handleMobileNav('hero');
            }}
            className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/[0.06] hover:text-white"
          >
            Home
          </a>
          <a
            href="#cinematic-showcase"
            onClick={(e) => {
              e.preventDefault();
              handleMobileNav('cinematic-showcase');
            }}
            className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/[0.06] hover:text-white"
          >
            Skill Packs & Pricing
          </a>
          <a
            href="#courses"
            onClick={(e) => {
              e.preventDefault();
              handleMobileNav('courses');
            }}
            className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/[0.06] hover:text-white"
          >
            Featured Courses
          </a>
          <div className="pt-1">
            <PWAInstallButton
              variant="mobile-drawer"
              onActionTaken={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}
    </header>
  );
};
