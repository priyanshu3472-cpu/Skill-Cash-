import React, { useState } from 'react';
import { ChevronRight, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'mobile-drawer' | 'footer' | 'account-row';
  onActionTaken?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'navbar',
  onActionTaken,
}) => {
  const { isInstallable, isInstalled, isIOS, platform, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Automatically suppress install triggers once running in standalone app mode
  if (isInstalled) {
    return null;
  }

  const handleTriggerInstall = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onActionTaken?.();
        return;
      }
    }
    setShowGuideModal(true);
  };

  const buttonContent = (() => {
    if (variant === 'account-row') {
      return (
        <button
          type="button"
          onClick={() => void handleTriggerInstall()}
          className="w-full min-h-[64px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <Smartphone className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
                {isIOS ? 'Install EduCash on iOS' : 'Install EduCash App'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {isInstallable
                  ? 'One-tap install for faster offline access'
                  : 'Add EduCash directly to your home screen'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
        </button>
      );
    }

    if (variant === 'mobile-drawer') {
      return (
        <button
          type="button"
          onClick={() => void handleTriggerInstall()}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 hover:bg-emerald-500/15 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Download className="w-4 h-4" />
            <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
          </span>
          <ChevronRight className="w-4 h-4 opacity-75" />
        </button>
      );
    }

    if (variant === 'footer') {
      return (
        <>
          <span className="text-slate-600" aria-hidden="true">
            &bull;
          </span>
          <button
            type="button"
            onClick={() => void handleTriggerInstall()}
            className="inline-flex items-center gap-1.5 hover:text-emerald-400 text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
          </button>
        </>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void handleTriggerInstall()}
        className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>
    );
  })();

  return (
    <>
      {buttonContent}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#101613] border border-emerald-500/35 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.8)] space-y-4 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="EduCash app icon"
                  className="w-11 h-11 rounded-xl border border-emerald-500/30 shrink-0"
                />
                <div>
                  <h2 id="pwa-install-guide-title" className="text-base font-bold text-white">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install EduCash App'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Fast standalone launch &amp; home screen access
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-400">1.</span>
                  <span>
                    Tap the <strong className="text-white inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline text-emerald-400" /></strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-400">2.</span>
                  <span>
                    Scroll down and select <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-400">3.</span>
                  <span>
                    Tap <strong className="text-white">Add</strong> to launch EduCash like a native app.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-400">1.</span>
                  <span>
                    Open your browser menu ({platform === 'android' ? 'three dots in Chrome / Brave' : 'address bar install icon or browser menu'}).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-400">2.</span>
                  <span>
                    Choose <strong className="text-white">Install EduCash</strong> or <strong className="text-white">Add to Home screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-emerald-400">3.</span>
                  <span>
                    Confirm <strong className="text-white">Install</strong> for instant app access without opening a browser tab.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] text-[#041409] font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
