/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Printer, QrCode } from 'lucide-react';

interface PermanentReceptionQrCardProps {
  compact?: boolean;
  onPreviewAttendance?: () => void;
}

export const PermanentReceptionQrCard: React.FC<PermanentReceptionQrCardProps> = ({
  compact = false,
  onPreviewAttendance,
}) => {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const attendanceUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/member/attendance?source=reception_qr`
      : '/member/attendance?source=reception_qr';

  useEffect(() => {
    let active = true;
    const build = async () => {
      try {
        const [svgStr, dataUrl] = await Promise.all([
          QRCode.toString(attendanceUrl, {
            type: 'svg',
            margin: 2,
            width: 320,
            color: { dark: '#090909', light: '#FFFFFF' },
          }),
          QRCode.toDataURL(attendanceUrl, {
            margin: 2,
            width: 640,
            color: { dark: '#090909', light: '#FFFFFF' },
          }),
        ]);
        if (!active) return;
        setQrSvg(svgStr);
        setQrDataUrl(dataUrl);
      } catch {
        // Fallback handled gracefully if canvas/svg generation fails
      }
    };
    void build();
    return () => {
      active = false;
    };
  }, [attendanceUrl]);

  const handleCopyLink = () => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(attendanceUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const handlePrintPoster = () => {
    window.print();
  };

  return (
    <div
      className={`rounded-xl border border-[#262626] bg-[#161616] ${
        compact ? 'p-5 space-y-4' : 'p-6 space-y-5'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#242424] pb-3.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold tracking-tight text-white flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#A3A3A3] shrink-0" strokeWidth={1.75} />
            <span className="truncate">
              {compact
                ? 'Reception Desk Check-In QR'
                : 'Gym Revolution Member Check-In & Departure QR'}
            </span>
          </h3>
          <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
            {compact
              ? 'Permanent desk QR for member check-in and departure.'
              : 'Print and place this single permanent QR code on the reception desk. Members scan it with their phone camera to Check In on arrival and confirm Departure when leaving.'}
          </p>
        </div>

        <span className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-[#2E2E2E] bg-[#121212] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span>Always Active</span>
        </span>
      </div>

      {/* Body */}
      <div
        className={`flex flex-col ${
          compact ? 'sm:flex-row items-center gap-5' : 'md:flex-row items-center gap-6'
        }`}
      >
        {/* Scannable QR Frame */}
        <div
          className={`rounded-xl bg-white border-2 border-[#DC2626] shrink-0 text-center print:border-black ${
            compact ? 'p-2.5' : 'p-3.5'
          }`}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Permanent Gym Revolution Reception Desk Check-In QR Code"
              className={compact ? 'h-28 w-28 mx-auto' : 'h-52 w-52 sm:h-56 sm:w-56'}
            />
          ) : qrSvg ? (
            <div
              className={compact ? 'h-28 w-28 mx-auto' : 'h-52 w-52'}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <div
              className={`${
                compact ? 'h-28 w-28' : 'h-52 w-52'
              } flex items-center justify-center text-xs text-black font-semibold`}
            >
              Generating QR...
            </div>
          )}
          <div className={`${compact ? 'mt-1.5 pt-1.5' : 'mt-2 pt-2'} border-t border-neutral-200`}>
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-neutral-900">
              Gym Revolution
            </p>
            <p className="text-[9px] font-semibold uppercase tracking-wide text-[#B91C2B]">
              Scan to Check In
            </p>
          </div>
        </div>

        {/* Actions (URL removed in compact mode) */}
        <div className="flex-1 w-full min-w-0 space-y-3.5 text-xs">
          {!compact && (
            <div className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-2.5 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
                Target Attendance URL
              </p>
              <code className="block font-mono text-[11px] text-[#D4D4D4] truncate" title={attendanceUrl}>
                {attendanceUrl}
              </code>
            </div>
          )}

          {!compact && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
              <div className="rounded-lg border border-[#262626] bg-[#121212] p-3">
                <p className="font-semibold uppercase tracking-[0.06em] text-white">1. Scan at Desk</p>
                <p className="text-[#A3A3A3] mt-1 leading-relaxed">
                  Member opens camera and scans this permanent desk QR. Unauthenticated users sign in and return automatically.
                </p>
              </div>
              <div className="rounded-lg border border-[#262626] bg-[#121212] p-3">
                <p className="font-semibold uppercase tracking-[0.06em] text-white">2. Tap Check In</p>
                <p className="text-[#A3A3A3] mt-1 leading-relaxed">
                  Active/expiring memberships are verified and check-in time is saved with a 12-hour duplicate guard.
                </p>
              </div>
              <div className="rounded-lg border border-[#262626] bg-[#121212] p-3">
                <p className="font-semibold uppercase tracking-[0.06em] text-white">3. Scan to Depart</p>
                <p className="text-[#A3A3A3] mt-1 leading-relaxed">
                  Scanning again while inside offers one-tap Departure confirmation and frees a live floor spot.
                </p>
              </div>
            </div>
          )}

          <div
            className={
              compact
                ? 'grid grid-cols-2 gap-2 print:hidden'
                : 'flex flex-wrap items-center gap-2 print:hidden'
            }
          >
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="gym-revolution-reception-qr.png"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#EF4444] transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{compact ? 'Download PNG' : 'Download QR PNG'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={handlePrintPoster}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#121212] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#444444] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3]" strokeWidth={1.75} />
              <span>{compact ? 'Print Poster' : 'Print Desk Poster'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#121212] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white hover:border-[#444444] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={2} />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3]" strokeWidth={1.75} />
              )}
              <span>{copied ? 'Copied' : compact ? 'Copy Link' : 'Copy QR Link'}</span>
            </button>
            {onPreviewAttendance && (
              <button
                type="button"
                onClick={onPreviewAttendance}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#121212] px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D4D4D4] hover:text-white hover:border-[#444444] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3]" strokeWidth={1.75} />
                <span>{compact ? 'Test Page' : 'Test QR Landing Page'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
