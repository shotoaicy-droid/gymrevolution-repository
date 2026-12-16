/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildWhatsAppChatUrl,
  normalizeIndianPhone,
  PhoneValidationResult,
} from '../../lib/whatsappService';

export interface WhatsAppMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipientName: string;
  recipientPhone: string;
  defaultMessage: string;
  title?: string;
  subtitle?: string;
  categoryBadge?: string;
  isVerifiedPaymentReceipt?: boolean;
}

export const WhatsAppMessageModal: React.FC<WhatsAppMessageModalProps> = ({
  isOpen,
  onClose,
  recipientName,
  recipientPhone,
  defaultMessage,
  title = 'Send WhatsApp Message',
  subtitle = 'Review and personalize message before opening WhatsApp click-to-chat',
  categoryBadge,
  isVerifiedPaymentReceipt = false,
}) => {
  const [message, setMessage] = useState(defaultMessage);
  const [copied, setCopied] = useState(false);
  const [phoneInfo, setPhoneInfo] = useState<PhoneValidationResult>(() =>
    normalizeIndianPhone(recipientPhone)
  );

  useEffect(() => {
    setMessage(defaultMessage);
  }, [defaultMessage]);

  useEffect(() => {
    setPhoneInfo(normalizeIndianPhone(recipientPhone));
  }, [recipientPhone]);

  if (!isOpen) return null;

  const chatResult = buildWhatsAppChatUrl(recipientPhone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleOpenWhatsApp = () => {
    if (!chatResult.url) return;
    window.open(chatResult.url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#2A2A2A] bg-[#121212] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#202020] px-6 py-4 bg-[#161616]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[#0B2218] border border-[#164E35] flex items-center justify-center text-[#25D366] shrink-0">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  id="wa-modal-title"
                  className="font-display text-base font-bold uppercase tracking-wide text-white truncate"
                >
                  {title}
                </h3>
                {categoryBadge && (
                  <span className="rounded border border-[#164E35] bg-[#0B2218] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                    {categoryBadge}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8E8E8E] truncate mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-[#8E8E8E] hover:bg-[#202020] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto text-xs">
          {/* Recipient Card */}
          <div className="rounded-xl border border-[#242424] bg-[#161616] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wider text-[#737373]">Recipient</p>
              <p className="font-semibold text-white text-sm truncate mt-0.5">{recipientName || 'Member / Guest'}</p>
              <div className="flex items-center gap-1.5 mt-1 font-mono text-[11px]">
                {phoneInfo.valid ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                    <span className="text-[#A3A3A3]">{phoneInfo.formatted}</span>
                    <span className="text-[10px] text-[#737373]">({phoneInfo.normalized})</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
                    <span className="text-[#FCA5A5]">{recipientPhone || 'No phone number provided'}</span>
                  </>
                )}
              </div>
            </div>

            {phoneInfo.valid && (
              <span className="rounded bg-[#164E35]/40 border border-[#164E35] px-2 py-1 text-[10px] font-semibold text-[#6EE7B7] shrink-0">
                Verified Indian Mobile
              </span>
            )}
          </div>

          {/* Invalid phone warning */}
          {!phoneInfo.valid && (
            <div className="rounded-xl border border-[#5C1A20] bg-[#1C0A0C] p-3 text-[11px] text-[#FCA5A5] flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#F87171]">Invalid Phone Number</p>
                <p className="mt-0.5 text-[#D4D4D4]">
                  {phoneInfo.error || 'Please update the phone number in member profile to send WhatsApp messages.'}
                </p>
              </div>
            </div>
          )}

          {/* Verified Receipt Badge Notice */}
          {isVerifiedPaymentReceipt && (
            <div className="rounded-xl border border-[#164E35] bg-[#081C13] p-3 text-[11px] text-[#6EE7B7] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#25D366] shrink-0" />
              <span>Official verified payment confirmation. Unverified/pending UPI submissions cannot generate receipts.</span>
            </div>
          )}

          {/* Message Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="wa-message-textarea" className="font-bold uppercase tracking-wider text-[#A3A3A3]">
                Message Preview (Editable)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMessage(defaultMessage)}
                  className="inline-flex items-center gap-1 text-[10px] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
                  title="Reset to default template"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-[10px] text-[#A3A3A3] hover:text-white transition-colors cursor-pointer"
                  title="Copy message to clipboard"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copied ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <textarea
              id="wa-message-textarea"
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-[#282828] bg-[#0E0E0E] p-3.5 text-xs text-white leading-relaxed focus:border-[#25D366] focus:outline-none focus:ring-1 focus:ring-[#25D366] font-sans"
              placeholder="Type message..."
            />

            <div className="flex items-center justify-between text-[10px] text-[#737373]">
              <span>{message.length} characters</span>
              <span>Opens in official WhatsApp Web or App</span>
            </div>
          </div>

          {/* Privacy & Safety Note */}
          <div className="rounded-lg bg-[#181818] p-2.5 text-[10px] text-[#8E8E8E] leading-normal">
            <span className="font-semibold text-white">Click-to-chat:</span> Tapping &quot;Open in WhatsApp&quot; launches your WhatsApp app or WhatsApp Web with this conversation prefilled. No automatic background messaging is triggered without your explicit send click.
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#202020] px-6 py-4 bg-[#161616] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#2D2D2D] bg-[#1F1F1F] px-4 py-2.5 font-bold uppercase tracking-wider text-xs text-[#D4D4D4] hover:bg-[#282828] hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!phoneInfo.valid || !message.trim()}
            onClick={handleOpenWhatsApp}
            className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#20BA5A] px-5 py-2.5 font-bold uppercase tracking-wider text-xs text-black shadow-lg shadow-[#25D366]/20 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Open in WhatsApp</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
