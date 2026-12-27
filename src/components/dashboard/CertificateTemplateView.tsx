import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { BLANK_CERTIFICATE_TEMPLATE_URL } from '../../utils/downloadUtils';
import type { IssuedCertificateRecord } from '../../utils/learningWorkspace';

interface CertificateTemplateViewProps {
  record: IssuedCertificateRecord;
  verificationUrl: string;
  compact?: boolean;
}

export const CertificateTemplateView: React.FC<CertificateTemplateViewProps> = ({
  record,
  verificationUrl,
  compact = false,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(verificationUrl, {
      width: compact ? 96 : 220,
      margin: 1,
      color: { dark: '#0B1016', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // ignore QR error cleanly
      });
    return () => {
      active = false;
    };
  }, [verificationUrl, compact]);

  return (
    <div
      className="relative w-full aspect-square rounded-lg overflow-hidden border border-[#D4AF37]/60 bg-[#F7F3E8] select-none shadow-lg"
      aria-label={`EduCash Certificate for ${record.studentName}`}
    >
      <img
        src={BLANK_CERTIFICATE_TEMPLATE_URL}
        alt="EduCash Certificate of Completion Template"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover block"
      />

      {/* Dynamic Student Name centered above top line */}
      <div
        className="absolute inset-x-[18%] text-center pointer-events-none"
        style={{ top: '35.2%' }}
      >
        <p
          className={`font-bold text-[#162033] tracking-tight truncate ${
            compact ? 'text-[9px] sm:text-[11px]' : 'text-sm sm:text-xl md:text-2xl'
          }`}
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          {record.studentName}
        </p>
      </div>

      {/* Dynamic Course Title centered above second line */}
      <div
        className="absolute inset-x-[13%] text-center pointer-events-none"
        style={{ top: '47.5%' }}
      >
        <p
          className={`font-bold text-[#162033] tracking-tight truncate ${
            compact ? 'text-[7px] sm:text-[9px]' : 'text-[11px] sm:text-[13.5px] md:text-[15px]'
          }`}
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          {record.courseTitle}
        </p>
      </div>

      {/* Date of Issue */}
      <div
        className="absolute text-center pointer-events-none"
        style={{ left: '30.6%', width: '14.2%', top: '63.3%' }}
      >
        <p
          className={`font-semibold text-[#162033] whitespace-nowrap leading-none ${
            compact ? 'text-[4.2px]' : 'text-[6.5px] sm:text-[8.5px] md:text-[9px]'
          }`}
        >
          {record.issuedDate}
        </p>
      </div>

      {/* Credential ID */}
      <div
        className="absolute flex justify-center pointer-events-none"
        style={{ left: '60.2%', width: '12.6%', top: '63.4%' }}
      >
        <p
          className={`font-sans font-bold tracking-tight text-[#162033] whitespace-nowrap leading-none ${
            compact ? 'text-[3.4px]' : 'text-[5px] sm:text-[6.2px] md:text-[6.8px]'
          }`}
        >
          {record.credentialId}
        </p>
      </div>

      {/* Real High-Contrast QR Code Overlay (SCAN TO VERIFY) */}
      {qrDataUrl && (
        <div
          className="absolute bg-white p-[1.5%] rounded-[2px] shadow-xs"
          style={{ left: '73.5%', top: '62.8%', width: '9.2%', aspectRatio: '1 / 1' }}
        >
          <img
            src={qrDataUrl}
            alt="Scan to verify credential QR code"
            className="w-full h-full block"
          />
        </div>
      )}

      {/* Left Signature: Sleek Abstract Executive Fountain-Pen SVG (No founder text name) */}
      <div
        className="absolute flex items-end justify-center pointer-events-none"
        style={{ left: '19%', width: '24%', top: '75.5%', height: '5.6%' }}
      >
        <svg viewBox="0 0 220 64" fill="none" className="w-full h-full" aria-hidden="true">
          <path
            d="M14 48 C44 10, 82 54, 108 24 C126 6, 134 46, 156 30 C174 18, 192 34, 208 28"
            stroke="#182235"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M36 53 Q112 61 198 49"
            stroke="#182235"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Right Signature: Cursive Signature + Printed Course Instructor Name */}
      <div
        className="absolute flex flex-col items-center justify-end pointer-events-none"
        style={{ left: '53%', width: '32%', top: '74.5%', height: '6.8%' }}
      >
        <svg viewBox="0 0 200 38" fill="none" className="w-[62%] h-[56%]" aria-hidden="true">
          <path
            d="M12 28 C44 4, 72 34, 104 15 C128 3, 156 30, 188 18"
            stroke="#182235"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
        <p
          className={`font-semibold text-[#162033] leading-tight text-center truncate max-w-full ${
            compact ? 'text-[4.5px]' : 'text-[6.5px] sm:text-[8px] md:text-[8.5px]'
          }`}
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          {record.instructorName}
        </p>
      </div>
    </div>
  );
};
