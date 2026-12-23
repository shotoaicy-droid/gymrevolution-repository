/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { MotionButton, MotionModalShell } from '../ui/MotionPrimitives';

export interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  busy?: boolean;
  details?: Array<{ label: string; value: string }>;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  busy = false,
  details,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  const isWarning = variant === 'warning';
  const isDanger = variant === 'danger';

  const confirmBtnClass = isDanger
    ? 'bg-[#E50914] hover:bg-red-600 text-white'
    : isWarning
    ? 'bg-amber-500 hover:bg-amber-400 text-black'
    : 'bg-emerald-500 hover:bg-emerald-400 text-black';

  return (
    <MotionModalShell
      open={open}
      onClose={onCancel}
      busy={busy}
      zIndexClass="z-[100]"
      maxWidthClass="max-w-md"
      ariaLabelledBy="confirm-action-title"
      panelClassName="rounded-2xl border border-zinc-800 bg-[#141417] p-6 shadow-2xl space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isDanger
                ? 'bg-red-500/10 border-red-500/30 text-red-400'
                : isWarning
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            {isDanger || isWarning ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div>
            <h3
              id="confirm-action-title"
              className="text-base font-black text-white tracking-tight"
            >
              {title}
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed mt-1">{description}</p>
          </div>
        </div>
        <MotionButton
          type="button"
          disabled={busy}
          disableLift
          onClick={onCancel}
          className="text-zinc-500 hover:text-white transition-colors p-1 rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          aria-label="Close confirmation dialog"
        >
          <X className="w-4 h-4" />
        </MotionButton>
      </div>

      {details && details.length > 0 && (
        <div className="rounded-xl bg-[#09090B] border border-zinc-800/80 divide-y divide-zinc-800/70">
          {details.map((row) => (
            <div
              key={row.label}
              className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <span className="text-zinc-500 font-medium">{row.label}</span>
              <span className="text-white font-bold text-right truncate max-w-[60%]">
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-1">
        <MotionButton
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="px-4 py-2.5 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          {cancelLabel}
        </MotionButton>
        <MotionButton
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed ${confirmBtnClass}`}
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{confirmLabel}</span>
        </MotionButton>
      </div>
    </MotionModalShell>
  );
};
