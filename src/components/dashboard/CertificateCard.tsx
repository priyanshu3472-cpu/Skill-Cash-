import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Download, ExternalLink, X } from 'lucide-react';
import QRCode from 'qrcode';
import { publishIssuedCertificateToFirestore } from '../../services/educashRealtime';
import { downloadCertificatePdf } from '../../utils/downloadUtils';
import {
  computeCertificateStats,
  countChecklistStats,
  generateCredentialId,
  getVerificationUrl,
  saveIssuedCertificate,
  type CourseWorkspaceSpec,
  type IssuedCertificateRecord,
} from '../../utils/learningWorkspace';
import { CertificateTemplateView } from './CertificateTemplateView';

interface CertificateCardProps {
  workspace: CourseWorkspaceSpec;
  learnerName: string;
  tierName: string;
  watchedMinutes: number;
  quizzesPassed: number;
  checkedChecklistItems?: Record<string, string[]>;
  issuedCredentialId?: string;
  onIssueCredential: (credentialId: string) => void;
  onOpenVerifyRoute: (credentialId: string) => void;
  onUnlockForDemo?: () => void;
}

export const CertificateCard: React.FC<CertificateCardProps> = ({
  workspace,
  learnerName,
  watchedMinutes,
  quizzesPassed,
  checkedChecklistItems,
  issuedCredentialId,
  onIssueCredential,
  onOpenVerifyRoute,
  onUnlockForDemo,
}) => {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [qrMiniUrl, setQrMiniUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const checklistStats = countChecklistStats(workspace, checkedChecklistItems);
  const stats = computeCertificateStats({
    watchedMinutes,
    totalHours: workspace.totalHours,
    quizzesPassed,
    totalQuizzes: workspace.totalQuizzes,
    checklistsCompleted: checklistStats.completedChecklists,
    totalChecklists: checklistStats.totalChecklists,
  });

  const activeCredentialId =
    issuedCredentialId ?? generateCredentialId(workspace.credentialPrefix, 8492);
  const verificationUrl = getVerificationUrl(activeCredentialId);

  const issuedDate = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    [],
  );

  const certificateRecord: IssuedCertificateRecord = {
    credentialId: activeCredentialId,
    studentName: learnerName,
    courseId: workspace.courseId,
    courseTitle: workspace.shortTitle,
    instructorName: workspace.instructorName,
    issuedDate,
  };

  // Automatically issue & persist verified record to local cache and public Firestore registry once unlocked
  useEffect(() => {
    if (stats.isUnlocked) {
      if (!issuedCredentialId) {
        const freshId = generateCredentialId(workspace.credentialPrefix);
        const freshRecord: IssuedCertificateRecord = {
          ...certificateRecord,
          credentialId: freshId,
        };
        onIssueCredential(freshId);
        saveIssuedCertificate(freshRecord);
        void publishIssuedCertificateToFirestore(freshRecord).catch(() => {});
      } else {
        saveIssuedCertificate(certificateRecord);
        void publishIssuedCertificateToFirestore(certificateRecord).catch(() => {});
      }
    }
  }, [stats.isUnlocked, issuedCredentialId, workspace.credentialPrefix]);

  // Real scannable QR code on the compact thumbnail card
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(verificationUrl, {
      width: 64,
      margin: 0,
      color: { dark: '#0B1016', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrMiniUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [verificationUrl]);

  const handleDownloadCertificate = async () => {
    if (!stats.isUnlocked) {
      setPreviewOpen(true);
      return;
    }

    setDownloading(true);
    try {
      saveIssuedCertificate(certificateRecord);
      void publishIssuedCertificateToFirestore(certificateRecord).catch(() => {});
      await downloadCertificatePdf(certificateRecord, verificationUrl);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <section
        aria-label="Course Certificate Status"
        className="rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/45 p-4 sm:p-5 shadow-sm"
      >
        <h2 className="hidden lg:block text-base sm:text-[17px] font-semibold text-slate-900 dark:text-white tracking-tight">
          Course Certificate Status
        </h2>
        <h2 className="lg:hidden text-base font-semibold text-slate-900 dark:text-white tracking-tight">
          Certificate Progress &amp; Status
        </h2>

        <div className="mt-3 flex items-start justify-between gap-2.5 sm:gap-3.5">
          {/* Left Status Metrics */}
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[9.5px] sm:text-[10px] font-semibold tracking-wider text-[#9A740D] dark:text-[#E5C76B] whitespace-nowrap">
              <Award className="w-3 h-3 text-[#D4AF37]" />
              <span>VERIFIED CERTIFICATE</span>
            </span>

            <p className="mt-2.5 text-[13px] sm:text-[15px] font-bold text-slate-900 dark:text-white tabular-nums leading-snug">
              {stats.hoursWatchedDecimal} / {workspace.totalHours}.0 Hours Watched ({stats.percentWatched}%)
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="hidden lg:inline">
                {quizzesPassed}/{workspace.totalQuizzes} Self-Check Quizzes Passed
                {stats.totalChecklists > 0
                  ? ` • ${stats.checklistsCompleted}/${stats.totalChecklists} Checklists`
                  : ''}
              </span>
              <span className="lg:hidden">
                {quizzesPassed}/{workspace.totalQuizzes} Quizzes Passed
                {stats.totalChecklists > 0
                  ? ` • ${stats.checklistsCompleted}/${stats.totalChecklists} Checklists`
                  : ''}
              </span>
            </p>

            {/* Desktop Gold Notice Box */}
            <div className="hidden lg:block mt-3 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/8 px-3 py-2 text-[11px] leading-snug text-[#8A6508] dark:text-[#DFC78B]">
              {stats.isUnlocked
                ? `Unlocked (${activeCredentialId}) — Verified QR & PDF Ready`
                : stats.totalChecklists > 0
                  ? 'Unlocks after >=90% Watch-Hours, Self-Check Quizzes & Quick Checklists'
                  : 'Certificate Unlocks at 100% Verified Watch-Hours & Passing Final Quiz'}
            </div>
          </div>

          {/* Right Gold-Framed Certificate Thumbnail */}
          <div className="flex items-center gap-2 shrink-0">
            <p className="lg:hidden text-[10.5px] text-right leading-tight text-slate-500 dark:text-slate-400 max-w-[74px]">
              {stats.isUnlocked ? 'Ready to Download' : 'Unlocks at 100%'}
            </p>

            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                aria-label="Preview EduCash Verified Certificate"
                className="w-[88px] sm:w-[122px] aspect-[4/3] rounded-md border-[2.5px] border-[#D4AF37] bg-gradient-to-br from-[#FFFDF7] via-[#F7F1E1] to-[#ECE2C6] p-1.5 sm:p-2 relative shadow-md hover:scale-[1.03] transition-transform text-left cursor-pointer"
              >
                <div className="border border-[#C9A438]/55 h-full w-full p-1.5 flex flex-col justify-between relative">
                  <div className="text-center">
                    <p className="text-[7px] font-bold tracking-wide text-[#8A6508]">EduCash</p>
                    <p
                      className="text-[8.5px] font-bold text-[#14171D] leading-tight mt-0.5"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      Verified Certificate
                    </p>
                  </div>

                  <div className="space-y-1 my-auto px-1">
                    <div className="h-[2px] w-full bg-[#D4AF37]/45 rounded-full" />
                    <div className="h-[2px] w-4/5 mx-auto bg-slate-400/50 rounded-full" />
                    <div className="h-[2px] w-3/5 mx-auto bg-slate-400/40 rounded-full" />
                  </div>

                  <div className="flex items-end justify-between gap-1 pt-0.5">
                    <span className="text-[6px] italic text-slate-600">{learnerName.split(' ')[0]}</span>
                    <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-[#F3DC8B] to-[#A67C1E] border border-[#FFF5CA] shrink-0" />
                    {qrMiniUrl ? (
                      <img src={qrMiniUrl} alt="Verification QR Code" className="w-4 h-4 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 bg-white border border-slate-300 shrink-0" />
                    )}
                  </div>
                </div>
              </button>
              <span className="hidden lg:block mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Preview
              </span>
            </div>
          </div>
        </div>

        {/* Full-Width Download Button */}
        <button
          type="button"
          onClick={handleDownloadCertificate}
          disabled={downloading}
          className={`mt-4 w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer ${
            stats.isUnlocked
              ? 'bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold'
              : 'bg-slate-100 dark:bg-[#161A21] border border-slate-200 dark:border-[#262C36] text-slate-500 dark:text-slate-400 hover:border-[#D4AF37]/45'
          }`}
        >
          {stats.isUnlocked ? (
            <>
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Generating PDF...' : 'Download PDF Certificate'}</span>
            </>
          ) : (
            <>
              <span className="hidden lg:inline">Download PDF (Locks until 100%)</span>
              <span className="lg:hidden">Download Certificate (Unlocks at 100%)</span>
            </>
          )}
        </button>
      </section>

      {/* Blank Certificate Template Preview & Verification Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="certificate-preview-title"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/45 p-4 sm:p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3
                  id="certificate-preview-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                >
                  EduCash Official Certificate Preview
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  Credential ID: {activeCredentialId} &bull; Instructor: {workspace.instructorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close certificate preview"
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#171B22] flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <CertificateTemplateView record={certificateRecord} verificationUrl={verificationUrl} />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <CheckCircle2
                  className={`w-4 h-4 ${stats.isUnlocked ? 'text-emerald-500' : 'text-[#D4AF37]'}`}
                />
                <span>
                  {stats.isUnlocked
                    ? 'Issued & publicly verifiable'
                    : `Complete >=90% watch time & ${Math.max(
                        0,
                        workspace.totalQuizzes - quizzesPassed,
                      )} quiz(zes)`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                {stats.isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      saveIssuedCertificate(certificateRecord);
                      void publishIssuedCertificateToFirestore(certificateRecord).catch(() => {});
                      setPreviewOpen(false);
                      onOpenVerifyRoute(activeCredentialId);
                    }}
                    className="px-3 py-2 rounded-lg border border-emerald-500/40 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Public Verify Page</span>
                  </button>
                ) : (
                  onUnlockForDemo && (
                    <button
                      type="button"
                      onClick={onUnlockForDemo}
                      className="px-3 py-2 rounded-lg border border-[#D4AF37]/45 text-xs font-semibold text-[#8A6508] dark:text-[#E5C76B] hover:bg-[#D4AF37]/10 cursor-pointer"
                    >
                      Simulate 100% Unlock
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={handleDownloadCertificate}
                  className="px-4 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-xs font-semibold cursor-pointer"
                >
                  {stats.isUnlocked ? 'Download PDF' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
