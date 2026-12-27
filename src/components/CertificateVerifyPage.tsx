import React, { useEffect, useState } from 'react';
import { ArrowLeft, Award, Check, Copy, Search, ShieldCheck, XCircle } from 'lucide-react';
import { fetchPublicCertificateById } from '../services/educashRealtime';
import {
  findCertificateById,
  getVerificationUrl,
  saveIssuedCertificate,
  type IssuedCertificateRecord,
} from '../utils/learningWorkspace';
import { CertificateTemplateView } from './dashboard/CertificateTemplateView';
import { GoldEduCashLogo } from './dashboard/DashboardIcons';

interface CertificateVerifyPageProps {
  credentialId: string;
  onNavigateCredential: (nextId: string) => void;
  onBackHome: () => void;
}

export const CertificateVerifyPage: React.FC<CertificateVerifyPageProps> = ({
  credentialId,
  onNavigateCredential,
  onBackHome,
}) => {
  const [lookupInput, setLookupInput] = useState(credentialId);
  const [record, setRecord] = useState<IssuedCertificateRecord | null>(() =>
    findCertificateById(credentialId),
  );
  const [checkingRegistry, setCheckingRegistry] = useState<boolean>(Boolean(credentialId.trim()));
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setLookupInput(credentialId);
    const cleaned = credentialId.trim();
    if (!cleaned) {
      setRecord(null);
      setCheckingRegistry(false);
      return;
    }

    const localMatch = findCertificateById(cleaned);
    setRecord(localMatch);
    setCheckingRegistry(!localMatch);

    let active = true;
    fetchPublicCertificateById(cleaned)
      .then((remoteRecord) => {
        if (!active) return;
        if (remoteRecord) {
          saveIssuedCertificate(remoteRecord);
          setRecord(remoteRecord);
        }
      })
      .catch(() => {
        // Keep local/seeded record fallback cleanly if offline
      })
      .finally(() => {
        if (active) setCheckingRegistry(false);
      });

    return () => {
      active = false;
    };
  }, [credentialId]);

  const verificationUrl = getVerificationUrl(record?.credentialId ?? credentialId);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned) return;
    onNavigateCredential(cleaned);
  };

  const handleCopyVerifyLink = async () => {
    try {
      await navigator.clipboard.writeText(verificationUrl);
    } catch {
      // ignore clipboard errors
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#090B0E] text-white flex flex-col">
      {/* Header Bar */}
      <header className="border-b border-[#1E232B] bg-[#0B0E13]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="cursor-pointer focus:outline-none"
            aria-label="Return to EduCash Home"
          >
            <GoldEduCashLogo />
          </button>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#1E232B] bg-[#111419] hover:border-[#D4AF37]/45 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to EduCash</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Lookup Bar */}
        <form
          onSubmit={handleLookupSubmit}
          className="rounded-2xl bg-[#111419] border border-[#1E232B] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter Credential ID (e.g. EC-FSWD-2026-8492 or EC-AICC-2026-4107)"
              aria-label="Credential ID Lookup"
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#090B0E] border border-[#1E232B] focus:border-[#D4AF37] focus:outline-none text-xs sm:text-sm font-mono text-white"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Verify Credential
          </button>
        </form>

        {!credentialId.trim() ? (
          <section className="rounded-2xl bg-[#111419] border border-[#D4AF37]/35 p-8 text-center space-y-3">
            <ShieldCheck className="w-10 h-10 text-[#D4AF37] mx-auto" />
            <h1 className="text-lg font-bold text-white">EduCash Public Credential Verifier</h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
              Scan the QR code printed on any EduCash Certificate PDF or enter the Credential ID
              above to verify authenticity directly from the public EduCash registry.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateCredential('EC-AICC-2026-4107')}
                className="px-3.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-xs font-mono text-[#F3DC8B] hover:bg-[#D4AF37]/10 cursor-pointer"
              >
                Sample: EC-AICC-2026-4107
              </button>
              <button
                type="button"
                onClick={() => onNavigateCredential('EC-FSWD-2026-8492')}
                className="px-3.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-xs font-mono text-[#F3DC8B] hover:bg-[#D4AF37]/10 cursor-pointer"
              >
                Sample: EC-FSWD-2026-8492
              </button>
            </div>
          </section>
        ) : checkingRegistry && !record ? (
          <section className="rounded-2xl bg-[#111419] border border-[#1E232B] p-8 text-center space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin mx-auto" />
            <h1 className="text-base font-semibold text-white">Checking EduCash Registry...</h1>
            <p className="text-xs text-slate-400 font-mono">{credentialId.toUpperCase()}</p>
          </section>
        ) : record ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Verified Details Card */}
            <section
              aria-label="Authenticated Credential Details"
              className="lg:col-span-5 rounded-2xl bg-[#111419] border border-[#D4AF37]/40 p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-xs font-bold tracking-wider text-emerald-400">
                  <ShieldCheck className="w-4 h-4" />
                  <span>AUTHENTICATED</span>
                </span>
                <Award className="w-5 h-5 text-[#D4AF37]" />
              </div>

              <div>
                <h1 className="text-xl font-bold text-white tracking-tight">
                  Official Credential Record
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  Issued by EduCash Academy &bull; Publicly verified without sign-in.
                </p>
              </div>

              <dl className="divide-y divide-[#1E232B] text-sm">
                <div className="py-3 flex items-center justify-between gap-3">
                  <dt className="text-xs text-slate-400">Student Name</dt>
                  <dd className="font-semibold text-white text-right">{record.studentName}</dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-3">
                  <dt className="text-xs text-slate-400">Course Completed</dt>
                  <dd className="font-semibold text-[#F3DC8B] text-right">{record.courseTitle}</dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-3">
                  <dt className="text-xs text-slate-400">Instructor Name</dt>
                  <dd className="font-medium text-slate-200 text-right">{record.instructorName}</dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-3">
                  <dt className="text-xs text-slate-400">Date of Issue</dt>
                  <dd className="font-medium text-slate-200 text-right">{record.issuedDate}</dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-3">
                  <dt className="text-xs text-slate-400">Credential ID</dt>
                  <dd className="font-mono text-xs font-bold text-white text-right">
                    {record.credentialId}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => void handleCopyVerifyLink()}
                className="w-full py-2 px-3 rounded-xl border border-[#1E232B] hover:border-[#D4AF37]/45 bg-[#090B0E] text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedLink ? 'Verification Link Copied' : 'Copy Public Verification Link'}</span>
              </button>
            </section>

            {/* Rendered Certificate Artwork */}
            <section
              aria-label="Rendered Certificate Artwork"
              className="lg:col-span-7 rounded-2xl bg-[#111419] border border-[#1E232B] p-4 sm:p-5"
            >
              <CertificateTemplateView record={record} verificationUrl={verificationUrl} />
            </section>
          </div>
        ) : (
          <section className="rounded-2xl bg-[#111419] border border-[#1E232B] p-8 text-center space-y-3">
            <XCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <h1 className="text-lg font-bold text-white">Credential Not Found</h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
              No certificate record matched <span className="font-mono text-slate-200">{credentialId}</span>.
              Verify the Credential ID or scan the official QR code on an issued EduCash certificate.
            </p>
          </section>
        )}
      </main>
    </div>
  );
};
