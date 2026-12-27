import React from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';

interface LegalTermsModalProps {
  topic: string | null;
  onClose: () => void;
}

const LEGAL_SECTIONS: Record<
  string,
  { subtitle: string; points: string[] }
> = {
  'Terms & Conditions': {
    subtitle: 'EduCash India Digital Learning & Affiliate Partner Agreement (Updated 2026)',
    points: [
      '1. Enrollment & Digital Access: Skill Pack purchases grant non-transferable lifetime course access, module updates, downloadable templates, and milestone certifications for the registered learner account.',
      '2. Verified Onboarding & KYC: Every learner must provide a valid 10-digit Indian mobile number and complete official checkout before dashboard activation. Sharing login credentials or submitting falsified KYC details results in account suspension.',
      '3. Affiliate Commissions & Payout Rules: Direct commissions (55%–71% by active tier) and 5% passive overrides apply strictly to verified referred enrollments. Withdrawals require two verified active referrals and valid UPI or Bank IMPS details.',
      '4. Integrity & Fair Use: Self-referrals, duplicate fake accounts, or automated quiz tampering forfeit accumulated rewards and certificate eligibility.',
    ],
  },
  'Legal Policies': {
    subtitle: 'Privacy, Data Protection & Digital Commerce Compliance',
    points: [
      '1. Data Protection: Learner profile details (name, email, and registered mobile number) are used strictly for course delivery, support resolution, and payout verification.',
      '2. External Links & Resources: Study guides, templates, and video references curated inside modules are vetted for safe educational use.',
      '3. Tax & GST Compliance: All partner payouts are settled in Indian Rupees (INR) subject to applicable statutory withholding norms.',
    ],
  },
  'About Us': {
    subtitle: 'High-Income Skill Education + Performance Affiliate Network',
    points: [
      'EduCash equips Indian learners with practical training in Digital Marketing, AI Content Creation, UI/UX Systems, Sales, and Full Stack Web Development alongside structured referral mentorship.',
    ],
  },
  'Contact Us': {
    subtitle: 'Official Support & Compliance Desk',
    points: [
      'Support Hours: Monday to Saturday, 10:00 AM – 7:00 PM IST via the in-app Live Support Desk.',
      'Compliance & Legal Escalations: support@educash.in',
    ],
  },
};

export const LegalTermsModal: React.FC<LegalTermsModalProps> = ({ topic, onClose }) => {
  if (!topic) return null;
  const content = LEGAL_SECTIONS[topic] ?? LEGAL_SECTIONS['Terms & Conditions'];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#101612] border border-[#D4AF37]/35 p-6 shadow-2xl text-white">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#E5B84B] shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div>
              <h2 id="legal-modal-title" className="text-lg font-bold text-white leading-snug">
                {topic}
              </h2>
              <p className="text-[11px] text-[#F3DC8B] mt-0.5">{content.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 max-h-[55vh] overflow-y-auto pr-1 text-xs sm:text-[13px] text-slate-300 leading-relaxed">
          {content.points.map((point, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5"
            >
              {point}
            </div>
          ))}
        </div>

        <div className="mt-5 pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>EduCash India &bull; Verified Policy</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs cursor-pointer"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};
