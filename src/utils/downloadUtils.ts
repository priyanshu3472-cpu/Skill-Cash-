import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { IssuedCertificateRecord } from './learningWorkspace';

export const BLANK_CERTIFICATE_TEMPLATE_URL = '/assets/aistudio/1798296099885_0a255f7d.png';

/**
 * CORS-safe fetch-to-Blob downloader with strict object URL revocation.
 */
export async function downloadBlobSafely(blob: Blob, filename: string): Promise<void> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const response = await fetch(objectUrl);
    const fetchedBlob = await response.blob();
    const downloadUrl = URL.createObjectURL(fetchedBlob);
    try {
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = filename;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates and downloads a real PDF file for Module Notes & Practice Checklists.
 */
export async function downloadResourcePdf(params: {
  title: string;
  filename: string;
  sections: string[];
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFillColor(17, 20, 25);
  doc.rect(0, 0, 595, 92, 'F');

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('EDUCASH ACADEMY • VERIFIED COURSE RESOURCE', 44, 36);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(params.title, 44, 66);

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);

  let y = 132;
  for (const line of params.sections) {
    const wrapped = doc.splitTextToSize(line, 505) as string[];
    doc.text(wrapped, 44, y);
    y += wrapped.length * 18 + 8;
  }

  doc.setDrawColor(212, 175, 55);
  doc.line(44, 780, 551, 780);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('EduCash Learning Workspace • Verified Curriculum Material', 44, 798);

  const pdfBlob = doc.output('blob');
  await downloadBlobSafely(pdfBlob, params.filename);
}

/**
 * Draws a sleek abstract executive fountain-pen signature (never plain text).
 */
function drawFounderAbstractSignature(ctx: CanvasRenderingContext2D, cx: number, baselineY: number) {
  ctx.save();
  ctx.strokeStyle = '#182235';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(cx - 110, baselineY - 10);
  ctx.bezierCurveTo(cx - 75, baselineY - 58, cx - 35, baselineY + 8, cx - 10, baselineY - 34);
  ctx.bezierCurveTo(cx + 12, baselineY - 64, cx + 22, baselineY + 6, cx + 45, baselineY - 22);
  ctx.bezierCurveTo(cx + 68, baselineY - 38, cx + 92, baselineY - 14, cx + 115, baselineY - 18);
  ctx.stroke();

  // Elegant underline flourish
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 82, baselineY - 4);
  ctx.quadraticCurveTo(cx, baselineY + 10, cx + 96, baselineY - 6);
  ctx.stroke();
  ctx.restore();
}

function drawInstructorSignatureAndName(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baselineY: number,
  instructorName: string,
) {
  ctx.save();
  // Cursive stroke above printed instructor name
  ctx.strokeStyle = '#182235';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 95, baselineY - 28);
  ctx.bezierCurveTo(cx - 55, baselineY - 62, cx - 22, baselineY - 16, cx + 8, baselineY - 44);
  ctx.bezierCurveTo(cx + 35, baselineY - 62, cx + 65, baselineY - 24, cx + 98, baselineY - 36);
  ctx.stroke();

  ctx.fillStyle = '#182235';
  ctx.font = '600 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(instructorName, cx, baselineY - 6, 440);
  ctx.restore();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Generates and downloads a single-page PDF Certificate rendered directly on top of
 * the attached Blank Certificate Template with dynamic student/course/credential/QR overlays.
 * Never displays Watch Hours or Accredited Hours.
 */
export async function downloadCertificatePdf(
  record: IssuedCertificateRecord,
  verificationUrl: string,
): Promise<void> {
  const size = 1600;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  try {
    const bgImg = await loadImage(BLANK_CERTIFICATE_TEMPLATE_URL);
    ctx.drawImage(bgImg, 0, 0, size, size);
  } catch {
    ctx.fillStyle = '#F7F3E8';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 24;
    ctx.strokeRect(48, 48, size - 96, size - 96);
  }

  // Student Name centered over first horizontal line (~40.5% y)
  ctx.fillStyle = '#162033';
  ctx.textAlign = 'center';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.fillText(record.studentName, size * 0.5, size * 0.395);

  // Course Title centered over second horizontal line (~52% y)
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(record.courseTitle, size * 0.5, size * 0.51, size * 0.72);

  // Date of Issue over Date line
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(record.issuedDate, size * 0.377, size * 0.648);

  // Credential ID over Credential line
  ctx.font = 'bold 14.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(record.credentialId, size * 0.665, size * 0.648);

  // Real QR Code over QR Square (x: ~73.5%..82.6%, y: ~62.8%..71.9%)
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, verificationUrl, {
    width: 152,
    margin: 1,
    color: { dark: '#0B1016', light: '#FFFFFF' },
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(size * 0.733, size * 0.626, size * 0.096, size * 0.096);
  ctx.drawImage(qrCanvas, size * 0.736, size * 0.629, size * 0.09, size * 0.09);

  // Left Signature: Abstract Founder fountain-pen lines (no founder plain name)
  drawFounderAbstractSignature(ctx, size * 0.309, size * 0.812);

  // Right Signature: Instructor cursive + printed name
  drawInstructorSignatureAndName(ctx, size * 0.691, size * 0.812, record.instructorName);

  const imgData = canvas.toDataURL('image/png', 1.0);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: [600, 600] });
  doc.addImage(imgData, 'PNG', 0, 0, 600, 600);
  const pdfBlob = doc.output('blob');
  await downloadBlobSafely(pdfBlob, `EduCash-Certificate-${record.credentialId}.pdf`);
}
