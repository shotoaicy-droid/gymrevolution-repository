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
      className={`rounded-xl border border-[#242424] bg-[#111111] ${
        compact ? 'p-4 space-y-3' : 'p-6 sm:p-8 space-y-5'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E1E1E] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#EF3340]" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#EF3340]">
              PERMANENT RECEPTION DESK QR
            </span>
          </div>
          <h3
            className={`font-display font-bold uppercase text-white mt-1 ${
              compact ? 'text-base' : 'text-xl sm:text-2xl'
            }`}
          >
            Gym Revolution Member Check-In &amp; Departure QR
          </h3>
          <p className="text-xs text-[#8E8E8E] mt-0.5 max-w-2xl">
            Print and place this single permanent QR code on the reception desk. Members scan it with their phone camera to open the attendance page, Check In on arrival, and confirm Departure when leaving.
          </p>
        </div>

        <span className="rounded-md border border-[#164E35] bg-[#0B2218] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7] shrink-0">
          Permanent · Always Active
        </span>
      </div>

      <div
        className={`flex flex-col ${
          compact ? 'sm:flex-row' : 'md:flex-row'
        } items-center gap-6`}
      >
        {/* Scannable QR Frame */}
        <div className="rounded-2xl bg-white p-4 border-4 border-[#E11D2E] shadow-xl shrink-0 text-center print:border-black">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Permanent Gym Revolution Reception Desk Check-In QR Code"
              className={compact ? 'h-36 w-36' : 'h-52 w-52 sm:h-56 sm:w-56'}
            />
          ) : qrSvg ? (
            <div
              className={compact ? 'h-36 w-36' : 'h-52 w-52'}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <div
              className={`${
                compact ? 'h-36 w-36' : 'h-52 w-52'
              } flex items-center justify-center text-xs text-black font-semibold`}
            >
              Generating QR...
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-neutral-200">
            <p className="font-display text-xs font-extrabold uppercase tracking-wider text-neutral-900">
              GYM REVOLUTION
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B91C2B]">
              Scan to Check In / Depart
            </p>
          </div>
        </div>

        {/* Instructions & Actions */}
        <div className="flex-1 w-full space-y-4 text-xs">
          <div className="rounded-lg border border-[#222222] bg-[#0B0B0B] p-3.5 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
              Target Attendance URL
            </p>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono text-[11px] text-[#E5E5E5] break-all">
                {attendanceUrl}
              </code>
            </div>
          </div>

          {!compact && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
              <div className="rounded-lg border border-[#1E1E1E] bg-[#0B0B0B] p-3">
                <p className="font-bold uppercase text-white">1. Scan at Desk</p>
                <p className="text-[#8E8E8E] mt-1">
                  Member opens camera and scans this permanent desk QR. Unauthenticated users sign in and return automatically.
                </p>
              </div>
              <div className="rounded-lg border border-[#1E1E1E] bg-[#0B0B0B] p-3">
                <p className="font-bold uppercase text-white">2. Tap Check In</p>
                <p className="text-[#8E8E8E] mt-1">
                  Active/expiring memberships are verified and check-in time is saved with a 12-hour duplicate guard.
                </p>
              </div>
              <div className="rounded-lg border border-[#1E1E1E] bg-[#0B0B0B] p-3">
                <p className="font-bold uppercase text-white">3. Scan to Depart</p>
                <p className="text-[#8E8E8E] mt-1">
                  Scanning again while inside offers one-tap Departure confirmation and frees a live floor spot.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="gym-revolution-reception-qr.png"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D2E] px-4 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#DC2626] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download QR PNG</span>
              </a>
            )}
            <button
              type="button"
              onClick={handlePrintPoster}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[#EF3340]" />
              <span>Print Desk Poster</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#A3A3A3]" />
              )}
              <span>{copied ? 'Link Copied' : 'Copy QR Link'}</span>
            </button>
            {onPreviewAttendance && (
              <button
                type="button"
                onClick={onPreviewAttendance}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#181818] px-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-white hover:border-[#E11D2E] cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>Test QR Landing Page</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
