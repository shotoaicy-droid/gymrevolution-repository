/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  IdCard,
  Maximize2,
  Minimize2,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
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

  // Countdown tick and auto-refresh when rotating presence window expires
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
          width: 800,
          color: { dark: '#090909', light: '#FFFFFF' },
          errorCorrectionLevel: 'H',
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

  // High-Resolution Print-Ready Entrance Poster (1080 x 1440)
  const handleDownloadPoster = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Red Accent Top Stripe
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 0, canvas.width, 16);

    // Outer Framing Border
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 6;
    ctx.strokeRect(32, 40, canvas.width - 64, canvas.height - 72);

    // Inner Subtle Border
    ctx.strokeStyle = '#27272A';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(46, 54, canvas.width - 92, canvas.height - 100);

    // Brand Eyebrow
    ctx.fillStyle = '#EF4444';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GYM REVOLUTION', canvas.width / 2, 110);

    // Main Poster Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 52px sans-serif';
    ctx.fillText('OFFICIAL FACILITY ATTENDANCE', canvas.width / 2, 175);

    // Subtitle
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '600 22px sans-serif';
    ctx.fillText('One Unified QR Code · For Members, Coaches & Staff', canvas.width / 2, 218);

    // White QR Container Card
    const qrBoxSize = 560;
    const qrBoxX = (canvas.width - qrBoxSize) / 2;
    const qrBoxY = 265;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

    // Crimson Frame on QR Box
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 8;
    ctx.strokeRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

    // Draw QR Code
    const img = new Image();
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = qrDataUrl;
    });
    ctx.drawImage(img, qrBoxX + 24, qrBoxY + 24, qrBoxSize - 48, qrBoxSize - 48);

    // Scan Prompt below QR
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('POINT YOUR SMARTPHONE CAMERA TO SCAN', canvas.width / 2, 875);

    // Feature Panel 1: For Members
    const panelY1 = 920;
    ctx.fillStyle = '#18181B';
    ctx.fillRect(80, panelY1, 440, 160);
    ctx.strokeStyle = '#3F3F46';
    ctx.lineWidth = 2;
    ctx.strokeRect(80, panelY1, 440, 160);

    ctx.fillStyle = '#EF4444';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FOR GYM MEMBERS', 104, panelY1 + 42);

    ctx.fillStyle = '#E4E4E7';
    ctx.font = '500 18px sans-serif';
    ctx.fillText('• Scan on arrival to Check In', 104, panelY1 + 82);
    ctx.fillText('• Scan before leaving to log Departure', 104, panelY1 + 116);
    ctx.fillText('• Session duration recorded automatically', 104, panelY1 + 146);

    // Feature Panel 2: For Coaches & Staff
    ctx.fillStyle = '#18181B';
    ctx.fillRect(560, panelY1, 440, 160);
    ctx.strokeStyle = '#3F3F46';
    ctx.lineWidth = 2;
    ctx.strokeRect(560, panelY1, 440, 160);

    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FOR COACHES & STAFF', 584, panelY1 + 42);

    ctx.fillStyle = '#E4E4E7';
    ctx.font = '500 18px sans-serif';
    ctx.fillText('• Scan on arrival to Clock In', 584, panelY1 + 82);
    ctx.fillText('• Scan on departure to Clock Out', 584, panelY1 + 116);
    ctx.fillText('• Verifies physical on-site presence', 584, panelY1 + 146);

    // Feature Panel 3: Fast Member ID Lookup (No Phone Needed)
    const panelY2 = 1110;
    ctx.fillStyle = '#141416';
    ctx.fillRect(80, panelY2, 920, 110);
    ctx.strokeStyle = '#27272A';
    ctx.lineWidth = 2;
    ctx.strokeRect(80, panelY2, 920, 110);

    ctx.fillStyle = '#F59E0B';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('FORGOT YOUR PHONE? NO PROBLEM', 104, panelY2 + 38);

    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 17px sans-serif';
    ctx.fillText('Give your Gym Member ID (e.g. GR-00001) or mobile number to the Front Desk for instant 1-click check-in.', 104, panelY2 + 76);

    // Footer
    ctx.fillStyle = '#71717A';
    ctx.font = '500 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`Permanent Entrance Terminal · v${qrConfig.version} · Powered by Gym Revolution Management`, canvas.width / 2, 1370);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `gym-revolution-entrance-poster-v${qrConfig.version}.png`;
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
          text: `Entrance QR regenerated (v${res.config.version}). Please download and print the new poster immediately.`,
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
            ? '6-digit live anti-proxy verification code is now active.'
            : 'Live verification code check is turned off (members check in directly).',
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

  // Fullscreen Reception Counter Screen Display Mode
  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-[120] bg-[#09090B] text-white flex flex-col justify-between p-6 sm:p-10 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#DC2626] text-white">
              <QrCode className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#EF4444]">
                GYM REVOLUTION FACILITY ATTENDANCE
              </p>
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
                Scan Entrance QR To Check In / Out
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-[#141417] px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-[#DC2626] transition-colors cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
            <span>Exit Fullscreen</span>
          </button>
        </div>

        <div className="my-auto py-8 flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-14 max-w-6xl mx-auto w-full">
          {/* Main Scannable QR Code */}
          <div className="rounded-3xl bg-white p-6 sm:p-8 border-4 border-[#DC2626] shadow-2xl shadow-red-950/40 text-center shrink-0">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Gym Revolution Common Entrance QR Code"
                className="w-64 h-64 sm:w-84 sm:h-84 object-contain mx-auto"
              />
            ) : (
              <div className="w-64 h-64 sm:w-84 sm:h-84 flex items-center justify-center text-black font-bold">
                Generating QR...
              </div>
            )}
            <div className="mt-3 pt-3 border-t border-neutral-200">
              <p className="text-sm font-black uppercase tracking-wider text-neutral-900">
                GYM REVOLUTION
              </p>
              <p className="text-xs font-bold uppercase tracking-wide text-[#DC2626]">
                Point phone camera to scan
              </p>
            </div>
          </div>

          {/* Right Side: Instructions & Live Anti-Proxy Code */}
          <div className="flex-1 w-full max-w-md space-y-4">
            {canViewPresenceCode && qrConfig.presenceVerificationEnabled && presence && (
              <div className="rounded-2xl bg-[#141417] border border-zinc-800 p-6 text-center space-y-3">
                <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-black uppercase tracking-widest">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Live Anti-Proxy Code</span>
                </div>
                <div className="font-mono text-5xl sm:text-6xl font-black tracking-[0.2em] text-white tabular-nums">
                  {presence.code.slice(0, 3)} {presence.code.slice(3)}
                </div>
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#DC2626] transition-all duration-1000 ease-linear"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="text-xs font-bold text-zinc-400">
                    Refreshes in <span className="text-white tabular-nums">{secondsLeft}s</span>
                  </p>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Enter this code on your phone to verify you are physically at the gym.
                </p>
              </div>
            )}

            {/* Instruction Badges */}
            <div className="rounded-2xl border border-zinc-800 bg-[#121215] p-5 space-y-3.5 text-xs">
              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-950/70 border border-red-800 text-[#EF4444] shrink-0 mt-0.5">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold uppercase tracking-wide text-white">For Gym Members</p>
                  <p className="text-zinc-400 mt-0.5">
                    Scan on arrival to Check In · Scan before leaving to log Workout Departure.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-zinc-800/80 pt-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-950/70 border border-emerald-800 text-emerald-400 shrink-0 mt-0.5">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold uppercase tracking-wide text-white">For Coaches &amp; Staff</p>
                  <p className="text-zinc-400 mt-0.5">
                    Scan to record your on-site shift Clock-In and Clock-Out.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-zinc-800/80 pt-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-950/70 border border-amber-800 text-amber-400 shrink-0 mt-0.5">
                  <IdCard className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-bold uppercase tracking-wide text-white">Forgot Your Phone?</p>
                  <p className="text-zinc-400 mt-0.5">
                    Mention your Gym Member ID (e.g. GR-00001) to Front Desk for instant 1-click check-in.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-800 pt-3 text-center text-xs text-zinc-500">
          Permanent Facility QR · Version v{qrConfig.version} · Gym Revolution Management
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-zinc-800 bg-[#141417] ${
        compact ? 'p-4 sm:p-5 space-y-4' : 'p-6 sm:p-8 space-y-5'
      }`}
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#EF4444]" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#EF4444]">
              Official Facility Entrance QR · v{qrConfig.version}
            </span>
          </div>
          <h3
            className={`font-black uppercase text-white tracking-tight mt-1 ${
              compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
            }`}
          >
            Members, Coaches &amp; Staff Entrance QR Code
          </h3>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl leading-relaxed">
            One permanent QR code for the entire facility. Automatically detects whether the user is a gym member (arrival check-in / departure duration) or staff/coach (shift clock-in / clock-out). Opening the link never logs attendance without user confirmation.
          </p>
        </div>

        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300 shrink-0">
          Permanent · Active
        </span>
      </div>

      {/* Feature Capability Highlights Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-xl border border-zinc-800 bg-[#0E0E10] p-2.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[#EF4444]">
            <UserCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Members</span>
          </div>
          <p className="text-[11px] text-zinc-300">Arrival check-in &amp; departure tracking</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#0E0E10] p-2.5 space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <Clock className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Staff &amp; Coaches</span>
          </div>
          <p className="text-[11px] text-zinc-300">On-duty shift clock-in &amp; clock-out</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#0E0E10] p-2.5 space-y-1">
          <div className="flex items-center gap-1.5 text-amber-400">
            <IdCard className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Member ID System</span>
          </div>
          <p className="text-[11px] text-zinc-300">No phone? Lookup GR-00001 at desk</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#0E0E10] p-2.5 space-y-1">
          <div className="flex items-center gap-1.5 text-blue-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Zero QR Clutter</span>
          </div>
          <p className="text-[11px] text-zinc-300">1 QR replaces individual badges</p>
        </div>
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

      <div className="flex flex-col lg:flex-row items-center lg:items-start gap-6">
        {/* Scannable QR Frame */}
        <div className="rounded-2xl bg-white p-4 border-4 border-[#DC2626] shadow-xl shrink-0 text-center print:border-black">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Permanent Gym Revolution Common Entrance QR Code"
              className={compact ? 'h-40 w-40' : 'h-52 w-52 sm:h-56 sm:w-56'}
            />
          ) : (
            <div
              className={`${
                compact ? 'h-40 w-40' : 'h-52 w-52'
              } flex items-center justify-center text-xs text-black font-semibold`}
            >
              Generating QR...
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-neutral-200">
            <p className="text-xs font-black uppercase tracking-wider text-neutral-900">
              GYM REVOLUTION
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#DC2626]">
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#EF4444]" />
                      <span>Reception Screen</span>
                    </button>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#DC2626] transition-all duration-1000 ease-linear"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Display this rotating code on the reception monitor or tablet. Members enter it after scanning the permanent QR to prevent remote check-ins.
                  </p>
                </>
              ) : (
                <p className="text-xs text-amber-300">
                  Presence code check is currently disabled. Members can check in using only the entrance QR code directly.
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
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 text-[11px] font-black uppercase tracking-wider text-white hover:bg-red-600 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Poster PNG</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#DC2626] transition-colors cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Full Screen Mode</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#DC2626] transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#DC2626] transition-colors cursor-pointer"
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
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-[11px] font-bold uppercase tracking-wider text-zinc-300 hover:text-white hover:border-[#DC2626] transition-colors cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#EF4444]" />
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
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#09090B] px-3 text-[11px] font-bold text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors disabled:opacity-50 cursor-pointer"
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
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3 text-[11px] font-bold text-red-300 hover:bg-red-500/20 transition-colors disabled:opacity-50 cursor-pointer"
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
