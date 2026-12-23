/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchEntranceQrConfigApi,
  fetchPresenceCodeApi,
  regenerateEntranceQrConfigApi,
  updateEntranceQrConfigApi,
} from '../../lib/membershipLifecycleService';
import type { EntranceQrConfig, PresenceCodeData } from '../../types/platform';
import { ConfirmActionModal } from './ConfirmActionModal';

interface PermanentReceptionQrCardProps {
  compact?: boolean;
  isOwner?: boolean;
  actorName?: string;
  canViewPresenceCode?: boolean;
  onPreviewAttendance?: (url: string) => void;
}

export const PermanentReceptionQrCard: React.FC<PermanentReceptionQrCardProps> = ({
  compact = false,
  isOwner = false,
  actorName,
  canViewPresenceCode = false,
  onPreviewAttendance,
}) => {
  const [qrConfig, setQrConfig] = useState<EntranceQrConfig>({
    tokenId: 'gr_entrance_main_v1',
    version: 1,
    presenceVerificationEnabled: true,
    presenceWindowSeconds: 60,
    incompleteThresholdHours: 4,
  });
  const [presence, setPresence] = useState<PresenceCodeData | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'regen' | 'toggle' | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadConfig = useCallback(async () => {
    const res = await fetchEntranceQrConfigApi();
    if (mountedRef.current && res.success && res.config) {
      setQrConfig(res.config);
    }
  }, []);

  const loadPresenceCode = useCallback(async () => {
    if (!canViewPresenceCode) return;
    const res = await fetchPresenceCodeApi();
    if (!mountedRef.current) return;
    if (res.success && res.code && res.expiresAtMs) {
      setPresence({
        code: res.code,
        expiresAtMs: res.expiresAtMs,
        remainingSeconds: res.remainingSeconds || 60,
        windowSeconds: res.windowSeconds || 60,
        tokenId: res.tokenId || qrConfig.tokenId,
        version: res.version || qrConfig.version,
        presenceVerificationEnabled: Boolean(res.presenceVerificationEnabled),
      });
      setSecondsLeft(Math.max(1, Math.ceil((res.expiresAtMs - Date.now()) / 1000)));
    }
  }, [canViewPresenceCode, qrConfig.tokenId, qrConfig.version]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (!canViewPresenceCode) return;
    void loadPresenceCode();
  }, [canViewPresenceCode, qrConfig.version, qrConfig.presenceVerificationEnabled, loadPresenceCode]);

  // Countdown tick and auto-refresh when rotating window expires
  useEffect(() => {
    if (!canViewPresenceCode || !presence?.expiresAtMs) return;
    const timer = window.setInterval(() => {
      const rem = Math.ceil((presence.expiresAtMs - Date.now()) / 1000);
      if (rem <= 0) {
        void loadPresenceCode();
      } else {
        setSecondsLeft(rem);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [canViewPresenceCode, presence?.expiresAtMs, loadPresenceCode]);

  const attendanceUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/attendance?source=entrance_qr&token=${encodeURIComponent(qrConfig.tokenId)}`
      : `/attendance?source=entrance_qr&token=${encodeURIComponent(qrConfig.tokenId)}`;

  useEffect(() => {
    let active = true;
    const build = async () => {
      try {
        const dataUrl = await QRCode.toDataURL(attendanceUrl, {
          margin: 2,
          width: 720,
          color: { dark: '#090909', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        });
        if (active) setQrDataUrl(dataUrl);
      } catch {
        // Ignore generation failure gracefully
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

  const handleDownloadPoster = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 1240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Accent border
    ctx.strokeStyle = '#E50914';
    ctx.lineWidth = 10;
    ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

    // Brand Header
    ctx.fillStyle = '#E50914';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GYM REVOLUTION', canvas.width / 2, 118);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 54px sans-serif';
    ctx.fillText('ENTRANCE ATTENDANCE QR', canvas.width / 2, 186);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '600 24px sans-serif';
    ctx.fillText('One permanent QR for Members & Staff', canvas.width / 2, 232);

    // White QR Card
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(190, 290, 580, 580);
    const img = new Image();
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = qrDataUrl;
    });
    ctx.drawImage(img, 220, 320, 520, 520);

    // Instructions
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px sans-serif';
    ctx.fillText('1. Scan with your phone camera', canvas.width / 2, 955);
    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 24px sans-serif';
    ctx.fillText('2. Sign in to open your attendance screen', canvas.width / 2, 1005);
    ctx.fillText('3. Enter the live 6-digit screen code & tap Check In', canvas.width / 2, 1052);
    ctx.fillText('4. Scan again when leaving & confirm Check Out', canvas.width / 2, 1099);

    ctx.fillStyle = '#71717A';
    ctx.font = '500 18px monospace';
    ctx.fillText(`QR Version v${qrConfig.version} · Permanent Entrance Code`, canvas.width / 2, 1170);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `gym-revolution-entrance-qr-v${qrConfig.version}.png`;
    a.click();
  };

  const handleRegenerate = async () => {
    setBusyAction('regen');
    setStatusMessage(null);
    try {
      const res = await regenerateEntranceQrConfigApi({ actorName });
      if (res.success && res.config) {
        setQrConfig(res.config);
        setStatusMessage({
          type: 'ok',
          text: `Entrance QR regenerated (v${res.config.version}). Replace printed posters immediately.`,
        });
      } else {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not regenerate entrance QR code.',
        });
      }
    } finally {
      setBusyAction(null);
      setConfirmRegenerateOpen(false);
    }
  };

  const handleTogglePresence = async () => {
    setBusyAction('toggle');
    setStatusMessage(null);
    try {
      const next = !qrConfig.presenceVerificationEnabled;
      const res = await updateEntranceQrConfigApi({
        presenceVerificationEnabled: next,
        actorName,
      });
      if (res.success && res.config) {
        setQrConfig(res.config);
        setStatusMessage({
          type: 'ok',
          text: next
            ? '6-digit live verification code is now required for member QR check-ins.'
            : 'Live verification code check is temporarily turned off.',
        });
      } else {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not update QR verification setting.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const progressPct = presence
    ? Math.max(0, Math.min(100, (secondsLeft / Math.max(1, presence.windowSeconds)) * 100))
    : 0;

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-[120] bg-[#09090B] text-white flex flex-col items-center justify-center p-6 sm:p-10">
        <button
          type="button"
          onClick={() => setFullscreen(false)}
          className="absolute top-6 right-6 inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-[#141417] px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-[#E50914] transition-colors"
        >
          <Minimize2 className="w-4 h-4" />
          <span>Exit Display</span>
        </button>

        <div className="text-center mb-6">
          <p className="text-xs font-black uppercase tracking-[0.28em] text-[#E50914]">
            Gym Revolution
          </p>
          <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight mt-1">
            Scan to Check In / Out
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            One entrance QR for both Members and Staff
          </p>
        </div>

        <div className="flex flex-col lg:flex-row items-center gap-8 lg:gap-12">
          <div className="rounded-3xl bg-white p-6 border-4 border-[#E50914] shadow-2xl">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Gym Revolution Common Entrance QR Code"
                className="w-64 h-64 sm:w-80 sm:h-80"
              />
            ) : (
              <div className="w-64 h-64 flex items-center justify-center text-black font-bold">
                Loading QR...
              </div>
            )}
          </div>

          {canViewPresenceCode && qrConfig.presenceVerificationEnabled && presence && (
            <div className="rounded-3xl bg-[#141417] border border-zinc-800 p-8 text-center min-w-[280px] sm:min-w-[340px] space-y-4">
              <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-black uppercase tracking-widest">
                <ShieldCheck className="w-4 h-4" />
                <span>Live Gym Code</span>
              </div>
              <div className="font-mono text-6xl sm:text-7xl font-black tracking-[0.18em] text-white tabular-nums">
                {presence.code.slice(0, 3)} {presence.code.slice(3)}
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-[#E50914] transition-all duration-1000 ease-linear"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="text-xs font-bold text-zinc-400">
                  Refreshes in <span className="text-white tabular-nums">{secondsLeft}s</span>
                </p>
              </div>
              <p className="text-xs text-zinc-500">
                Enter this code after scanning to verify you are at the gym.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-zinc-800 bg-[#141417] ${
        compact ? 'p-4 space-y-4' : 'p-6 sm:p-8 space-y-5'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#E50914]" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#E50914]">
              Common Entrance QR · v{qrConfig.version}
            </span>
          </div>
          <h3
            className={`font-black uppercase text-white tracking-tight mt-1 ${
              compact ? 'text-base' : 'text-xl sm:text-2xl'
            }`}
          >
            Members &amp; Staff Entrance QR Code
          </h3>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            One permanent QR for the gym entrance. Scanning opens Gym Revolution, requires login, and routes Members and Staff to their own attendance screens. Opening the link never records attendance automatically.
          </p>
        </div>

        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300 shrink-0">
          Permanent · Active
        </span>
      </div>

      {statusMessage && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            statusMessage.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/35 bg-red-500/10 text-red-300'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      <div
        className={`flex flex-col ${
          compact ? 'lg:flex-row' : 'lg:flex-row'
        } items-center lg:items-start gap-6`}
      >
        {/* Scannable QR Frame */}
        <div className="rounded-2xl bg-white p-4 border-4 border-[#E50914] shadow-xl shrink-0 text-center print:border-black">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Permanent Gym Revolution Common Entrance QR Code"
              className={compact ? 'h-36 w-36' : 'h-52 w-52 sm:h-56 sm:w-56'}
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
            <p className="text-xs font-black uppercase tracking-wider text-neutral-900">
              GYM REVOLUTION
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#E50914]">
              Members &amp; Staff Entrance
            </p>
          </div>
        </div>

        {/* Live Code + Actions */}
        <div className="flex-1 w-full space-y-4">
          {canViewPresenceCode && (
            <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-white">
                    Live 6-Digit Presence Verification Code
                  </span>
                </div>
                <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                  {qrConfig.presenceVerificationEnabled
                    ? presence
                      ? `Refreshes in ${secondsLeft}s`
                      : 'Loading...'
                    : 'Verification Off'}
                </span>
              </div>

              {qrConfig.presenceVerificationEnabled ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="font-mono text-3xl sm:text-4xl font-black tracking-[0.2em] text-white tabular-nums">
                      {presence
                        ? `${presence.code.slice(0, 3)} ${presence.code.slice(3)}`
                        : '--- ---'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setFullscreen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition-colors"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#E50914]" />
                      <span>Reception Screen</span>
                    </button>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#E50914] transition-all duration-1000 ease-linear"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Display this rotating code on the reception monitor or tablet. Members enter it after scanning the permanent QR to prevent remote check-ins without relying on GPS.
                  </p>
                </>
              ) : (
                <p className="text-xs text-amber-300">
                  Presence code check is currently disabled by the owner. Members can check in using only the entrance QR code.
                </p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-3.5 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Permanent Entrance QR URL
            </p>
            <code className="font-mono text-[11px] text-zinc-200 break-all block">
              {attendanceUrl}
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            {qrDataUrl && (
              <button
                type="button"
                onClick={() => void handleDownloadPoster()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#E50914] px-4 text-[11px] font-black uppercase tracking-wider text-white hover:bg-red-600 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Poster PNG</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#E50914] transition-colors"
            >
              <Printer className="h-3.5 w-3.5 text-[#E50914]" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#E50914] transition-colors"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>
            {onPreviewAttendance && (
              <button
                type="button"
                onClick={() => onPreviewAttendance(attendanceUrl)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white hover:border-[#E50914] transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#E50914]" />
                <span>Test QR</span>
              </button>
            )}
          </div>

          {isOwner && (
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-zinc-800/80 print:hidden">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleTogglePresence()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#09090B] px-3 text-[11px] font-bold text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {qrConfig.presenceVerificationEnabled
                    ? 'Disable 6-Digit Code'
                    : 'Enable 6-Digit Code'}
                </span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmRegenerateOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3 text-[11px] font-bold text-red-300 hover:bg-red-500/20 transition-colors disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate Permanent QR</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmActionModal
        open={confirmRegenerateOpen}
        title="Regenerate Permanent Entrance QR?"
        description="This immediately invalidates all currently printed QR posters at the entrance. You will need to download and print the new QR code right away."
        confirmLabel="Regenerate QR"
        variant="danger"
        busy={busyAction === 'regen'}
        details={[
          { label: 'Current Version', value: `v${qrConfig.version}` },
          { label: 'New Version', value: `v${qrConfig.version + 1}` },
        ]}
        onCancel={() => setConfirmRegenerateOpen(false)}
        onConfirm={() => void handleRegenerate()}
      />
    </div>
  );
};
