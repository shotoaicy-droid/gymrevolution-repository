/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  QrCode,
  Search,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import type { MemberDirectoryRow } from '../../modules/staff/types/staffPortal';

export interface ScannedResultState {
  type: 'gym_entrance' | 'member' | 'unsupported';
  rawText: string;
  token?: string;
  member?: MemberDirectoryRow;
  message?: string;
}

export interface OptionalQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Current logged in staff shift context
  currentStaffUid?: string;
  currentStaffName?: string;
  isStaffOnDuty?: boolean;
  onStaffCheckIn?: (input: {
    method?: 'staff_qr_scan' | 'manual_terminal';
    shiftType?: string;
    notes?: string;
    qrToken?: string;
    presenceCode?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onStaffCheckOut?: (input: {
    recordId?: string;
    method?: 'staff_qr_scan' | 'manual_terminal';
    notes?: string;
    qrToken?: string;
    presenceCode?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  // Members directory for looking up members by ID/QR
  members?: MemberDirectoryRow[];
  onMemberCheckIn?: (memberUid: string, method: 'front_desk') => Promise<{ allowed?: boolean; message?: string } | void>;
  onMemberDepart?: (memberUid: string, recordId?: string) => Promise<{ success?: boolean; error?: string } | void>;
  onOpenMemberProfile?: (memberUid: string) => void;
  onSetStatus?: (msg: string) => void;
  onSetError?: (err: string) => void;
}

export const OptionalQrScannerModal: React.FC<OptionalQrScannerModalProps> = ({
  isOpen,
  onClose,
  currentStaffUid,
  currentStaffName = 'Staff Member',
  isStaffOnDuty = false,
  onStaffCheckIn,
  onStaffCheckOut,
  members = [],
  onMemberCheckIn,
  onMemberDepart,
  onOpenMemberProfile,
  onSetStatus,
  onSetError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  const [cameraPermissionState, setCameraPermissionState] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<ScannedResultState | null>(null);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  // Stop camera tracks cleanly
  const stopCameraStream = useCallback(() => {
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }
  }, []);

  // Parse scanned raw text to identify code type
  const parseScannedCode = useCallback(
    (raw: string): ScannedResultState => {
      const text = raw.trim();
      if (!text) {
        return { type: 'unsupported', rawText: text, message: 'Scanned code is empty.' };
      }

      // Check if it represents the Gym's Common Entrance QR
      // Supported patterns:
      // 1. URL containing /attendance with token or entrance_qr
      // 2. Token starting with gr_entrance_ or equal to ENTRANCE_QR
      // 3. Exact string 'gr_entrance_main_v1' or 'ENTRANCE_QR'
      const isEntranceUrl =
        text.includes('/attendance') &&
        (text.includes('source=entrance_qr') || text.includes('token='));
      const isEntranceToken =
        /^gr_entrance_/i.test(text) ||
        text.toUpperCase() === 'ENTRANCE_QR' ||
        text === 'gr_entrance_main_v1';

      if (isEntranceUrl || isEntranceToken) {
        let extractedToken = 'gr_entrance_main_v1';
        if (isEntranceUrl) {
          try {
            const urlObj = new URL(text, window.location.origin);
            extractedToken = urlObj.searchParams.get('token') || 'gr_entrance_main_v1';
          } catch {
            extractedToken = 'gr_entrance_main_v1';
          }
        } else {
          extractedToken = text;
        }

        return {
          type: 'gym_entrance',
          rawText: text,
          token: extractedToken,
          message: 'Gym Reception Desk / Entrance QR Code verified.',
        };
      }

      // Check if it represents a Gym Member ID or Member Record
      // Supported patterns:
      // 1. Standard Gym Member ID format: GR-00001, GR-001, etc.
      // 2. Member UID matching members array
      // 3. URL containing memberId or uid query param
      let cleanCandidate = text;
      if (text.includes('/staff/members') || text.includes('memberId=')) {
        try {
          const urlObj = new URL(text, window.location.origin);
          cleanCandidate =
            urlObj.searchParams.get('search') ||
            urlObj.searchParams.get('memberId') ||
            urlObj.searchParams.get('uid') ||
            text;
        } catch {
          cleanCandidate = text;
        }
      }

      const normalizedCandidate = cleanCandidate.trim().toUpperCase();

      const matchedMember = members.find((m) => {
        const id = (m.memberId || '').trim().toUpperCase();
        const uid = (m.uid || '').trim();
        const phone = (m.phone || '').trim();
        const email = (m.email || '').trim().toLowerCase();
        return (
          (id && id === normalizedCandidate) ||
          (uid && uid === cleanCandidate.trim()) ||
          (phone && phone === cleanCandidate.trim()) ||
          (email && email === cleanCandidate.trim().toLowerCase())
        );
      });

      if (matchedMember) {
        return {
          type: 'member',
          rawText: text,
          member: matchedMember,
          message: `Member profile located: ${matchedMember.displayName}`,
        };
      }

      // If it looks like a GR-XXXXX ID format but member was not found in active list
      if (/^GR-\d+$/i.test(normalizedCandidate)) {
        return {
          type: 'unsupported',
          rawText: text,
          message: `Member ID ${normalizedCandidate} was not found in the gym directory.`,
        };
      }

      // Unsupported or external QR code
      return {
        type: 'unsupported',
        rawText: text,
        message: 'Invalid or unsupported QR code. Please scan a Gym Revolution entrance QR or Member ID.',
      };
    },
    [members]
  );

  // Frame decoding loop using jsQR
  const startScanningLoop = useCallback(() => {
    const scanFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });

          if (code && code.data) {
            const parsed = parseScannedCode(code.data);
            setScannedResult(parsed);
            stopCameraStream();
            return;
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(scanFrame);
    };

    animFrameIdRef.current = requestAnimationFrame(scanFrame);
  }, [parseScannedCode, stopCameraStream]);

  // Request camera ONLY when modal is open
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      setCameraPermissionState('idle');
      setCameraError(null);
      setScannedResult(null);
      setActionSuccessMessage(null);
      return;
    }

    let isMounted = true;
    setCameraPermissionState('requesting');
    setCameraError(null);

    const initCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera access is not supported by your browser.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        setCameraPermissionState('granted');

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play().catch(() => {});
        }

        startScanningLoop();
      } catch (err: unknown) {
        if (!isMounted) return;
        setCameraPermissionState('denied');
        const errMessage =
          err instanceof Error
            ? err.message
            : 'Camera permission denied or camera device unavailable.';
        setCameraError(errMessage);
      }
    };

    void initCamera();

    return () => {
      isMounted = false;
      stopCameraStream();
    };
  }, [isOpen, startScanningLoop, stopCameraStream]);

  // Manual code entry handler
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCodeInput.trim()) return;
    const parsed = parseScannedCode(manualCodeInput.trim());
    setScannedResult(parsed);
    stopCameraStream();
  };

  // Reset to scan another code
  const handleScanAgain = () => {
    setScannedResult(null);
    setActionSuccessMessage(null);
    setManualCodeInput('');
    if (cameraPermissionState === 'granted' || cameraPermissionState === 'idle') {
      // Re-trigger scanning loop
      if (videoRef.current && streamRef.current) {
        startScanningLoop();
      }
    }
  };

  // Staff check in/out action
  const handleStaffPunchAction = async (direction: 'in' | 'out') => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      if (direction === 'in' && onStaffCheckIn) {
        const res = await onStaffCheckIn({
          method: 'staff_qr_scan',
          qrToken: scannedResult?.token || 'ENTRANCE_QR',
          notes: 'Checked in via Optional QR Scanner',
        });
        if (res.success) {
          setActionSuccessMessage('Staff shift check-in recorded successfully.');
          onSetStatus?.('Checked in successfully via QR scanner.');
        } else {
          onSetError?.(res.error || 'Failed to record shift check-in.');
        }
      } else if (direction === 'out' && onStaffCheckOut) {
        const res = await onStaffCheckOut({
          method: 'staff_qr_scan',
          qrToken: scannedResult?.token || 'ENTRANCE_QR',
          notes: 'Checked out via Optional QR Scanner',
        });
        if (res.success) {
          setActionSuccessMessage('Staff shift check-out completed successfully.');
          onSetStatus?.('Shift check-out recorded successfully via QR scanner.');
        } else {
          onSetError?.(res.error || 'Failed to record shift check-out.');
        }
      }
    } finally {
      setActionBusy(false);
    }
  };

  // Member check-in action
  const handleMemberCheckInAction = async (memberUid: string) => {
    if (!onMemberCheckIn || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await onMemberCheckIn(memberUid, 'front_desk');
      if (res && res.message) {
        setActionSuccessMessage(res.message);
      } else {
        setActionSuccessMessage('Member check-in recorded successfully.');
      }
    } finally {
      setActionBusy(false);
    }
  };

  // Member departure action
  const handleMemberDepartAction = async (memberUid: string) => {
    if (!onMemberDepart || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await onMemberDepart(memberUid);
      if (res && res.error) {
        onSetError?.(res.error);
      } else {
        setActionSuccessMessage('Member departure recorded.');
      }
    } finally {
      setActionBusy(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#303030] bg-[#141414] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#262626] bg-[#1A1A1A] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DC2626]/20 border border-[#DC2626]/40 text-[#EF4444]">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h2 id="qr-scanner-title" className="text-sm font-bold uppercase tracking-wider text-white">
                Gym QR Scanner
              </h2>
              <p className="text-[11px] text-[#A3A3A3]">
                Optional scanner for gym entrance QR &amp; member attendance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#303030] bg-[#222222] text-[#A3A3A3] hover:text-white hover:border-[#DC2626] transition-colors cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Action Success Announcement */}
          {actionSuccessMessage && (
            <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/40 p-4 text-emerald-300 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-200">
                  Attendance Action Completed
                </p>
                <p className="text-xs text-emerald-300/90">{actionSuccessMessage}</p>
                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleScanAgain}
                    className="rounded-lg bg-emerald-800 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    Scan Another Code
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-emerald-700/60 bg-transparent px-3 py-1.5 text-[11px] font-semibold text-emerald-200 uppercase tracking-wider hover:bg-emerald-900/50 cursor-pointer"
                  >
                    Done / Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Result View */}
          {!actionSuccessMessage && scannedResult && (
            <div className="rounded-xl border border-[#303030] bg-[#1A1A1A] p-4 space-y-3">
              {scannedResult.type === 'gym_entrance' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Common Gym Entrance QR Verified
                    </span>
                  </div>
                  <p className="text-xs text-[#D4D4D4]">
                    Verified attendance punch for {currentStaffName}.
                  </p>
                  <div className="rounded-lg border border-[#2B2B2B] bg-[#101010] p-3 text-xs flex items-center justify-between">
                    <span className="text-[#A3A3A3]">Current Shift Status:</span>
                    <span
                      className={`font-semibold uppercase tracking-wider ${
                        isStaffOnDuty ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {isStaffOnDuty ? 'On Duty' : 'Off Duty'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isStaffOnDuty ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleStaffPunchAction('out')}
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>{actionBusy ? 'Processing...' : 'Clock Out of Shift'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleStaffPunchAction('in')}
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <LogIn className="h-4 w-4" />
                        <span>{actionBusy ? 'Processing...' : 'Clock In for Shift'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleScanAgain}
                      className="rounded-lg border border-[#333333] bg-[#222222] px-3 py-2 text-xs font-semibold text-[#A3A3A3] hover:text-white uppercase tracking-wider cursor-pointer"
                    >
                      Scan Again
                    </button>
                  </div>
                </div>
              )}

              {scannedResult.type === 'member' && scannedResult.member && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[#EF4444]">
                      <User className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-bold uppercase tracking-wider">
                        Member Profile Identified
                      </span>
                    </div>
                    <span className="rounded-md border border-[#303030] bg-[#101010] px-2 py-0.5 text-[10px] font-mono font-bold text-white">
                      {scannedResult.member.memberId || 'NO ID'}
                    </span>
                  </div>

                  <div className="rounded-lg border border-[#2B2B2B] bg-[#101010] p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-white font-semibold text-sm">
                        {scannedResult.member.displayName}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          scannedResult.member.membershipStatus === 'active'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : scannedResult.member.membershipStatus === 'expiring_soon'
                            ? 'bg-amber-950 text-amber-400 border border-amber-800'
                            : 'bg-rose-950 text-rose-400 border border-rose-800'
                        }`}
                      >
                        {scannedResult.member.membershipStatus}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A3A3A3]">
                      Plan: {scannedResult.member.planName || 'No active plan'} · Phone:{' '}
                      {scannedResult.member.phone || 'None'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleMemberCheckInAction(scannedResult.member!.uid)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>{actionBusy ? 'Recording...' : 'Check In Member'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleMemberDepartAction(scannedResult.member!.uid)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#303030] bg-[#222222] hover:border-amber-600 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-amber-300 disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Depart</span>
                    </button>
                    {onOpenMemberProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenMemberProfile(scannedResult.member!.uid);
                          onClose();
                        }}
                        className="rounded-lg border border-[#303030] bg-[#222222] px-3 py-2 text-xs font-semibold text-[#A3A3A3] hover:text-white uppercase tracking-wider cursor-pointer"
                      >
                        View Profile
                      </button>
                    )}
                  </div>
                </div>
              )}

              {scannedResult.type === 'unsupported' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Unrecognized QR Code
                    </span>
                  </div>
                  <p className="text-xs text-[#A3A3A3] leading-relaxed">
                    {scannedResult.message ||
                      'Invalid or unsupported QR code. Please scan a Gym Revolution entrance QR or valid Member ID.'}
                  </p>
                  <div className="rounded-lg border border-[#2B2B2B] bg-[#101010] p-2.5 font-mono text-[11px] text-[#888888] break-all">
                    Scanned: {scannedResult.rawText}
                  </div>
                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleScanAgain}
                      className="rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer transition-colors"
                    >
                      Scan Again
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-lg border border-[#303030] bg-[#222222] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Camera Viewport (shown when not viewing result) */}
          {!scannedResult && !actionSuccessMessage && (
            <div className="space-y-3">
              {cameraPermissionState === 'denied' || cameraError ? (
                <div className="rounded-xl border border-rose-950/60 bg-[#1F1012] p-4 text-center space-y-2">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-950 border border-rose-800 text-[#EF4444]">
                    <Camera className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                    Camera Access Unavailable
                  </p>
                  <p className="text-xs text-[#B8B8B8] max-w-sm mx-auto">
                    {cameraError ||
                      'Camera access was denied or is not supported. You can enter or paste the code manually below.'}
                  </p>
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden border border-[#303030] bg-black aspect-square max-h-72 mx-auto flex items-center justify-center">
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {/* Viewfinder Target Overlay */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="relative h-44 w-44 rounded-xl border-2 border-[#DC2626]/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] flex items-center justify-center">
                      <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#EF4444]" />
                      <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#EF4444]" />
                      <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#EF4444]" />
                      <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#EF4444]" />
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/80 bg-black/60 px-2 py-0.5 rounded">
                        Align QR Code
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Manual Code Entry Form */}
              <form onSubmit={handleManualSubmit} className="pt-2 border-t border-[#262626] space-y-2">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Or Enter Gym Code / Member ID Manually
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualCodeInput}
                    onChange={(e) => setManualCodeInput(e.target.value)}
                    placeholder="e.g. GR-00001 or ENTRANCE_QR"
                    className="flex-1 h-9 rounded-lg border border-[#303030] bg-[#101010] px-3 text-xs font-mono text-white focus:outline-none focus:border-[#DC2626]"
                  />
                  <button
                    type="submit"
                    disabled={!manualCodeInput.trim()}
                    className="h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-4 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    Identify
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#262626] bg-[#161616] px-4 py-2.5 sm:px-5 flex items-center justify-between text-[11px] text-[#8C8C8C]">
          <span>Camera active only while scanner is open.</span>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-[#D4D4D4] hover:text-white uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
