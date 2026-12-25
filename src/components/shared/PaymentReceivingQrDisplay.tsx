/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Upload } from 'lucide-react';
import type { UpiPaymentSettings } from '../../types/platform';
import {
  buildUpiPaymentUri,
  isValidUpiId,
  resolveEffectivePaymentQrMode,
  sanitizePaymentQrUrl,
} from '../../lib/paymentService';

export interface PaymentReceivingQrDisplayProps {
  upiConfig: UpiPaymentSettings;
  amountInr?: number;
  transactionRef?: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  showCaption?: boolean;
  onEditClick?: () => void;
  editLabel?: string;
  className?: string;
}

const SIZE_MAP: Record<'sm' | 'md' | 'lg', { box: string; img: string }> = {
  sm: { box: 'h-36 w-36', img: 'h-32 w-32' },
  md: { box: 'h-48 w-48', img: 'h-44 w-44' },
  lg: { box: 'h-56 w-56', img: 'h-52 w-52' },
};

/**
 * Reusable live-synced Payment Receiving QR frame.
 * - Renders the Owner-uploaded QR image when mode is `uploaded`
 * - Renders an auto-generated dynamic UPI QR when mode is `dynamic` and UPI ID is valid
 * - Otherwise renders an intentional BLANK reserved space so it can be updated live anytime
 */
export const PaymentReceivingQrDisplay: React.FC<PaymentReceivingQrDisplayProps> = ({
  upiConfig,
  amountInr,
  transactionRef = 'GYMREV',
  description,
  size = 'md',
  showCaption = true,
  onEditClick,
  editLabel = 'Upload / Update QR',
  className = '',
}) => {
  const effectiveMode = resolveEffectivePaymentQrMode(upiConfig);
  const uploadedQrUrl = sanitizePaymentQrUrl(upiConfig.paymentQrImageUrl);
  const [dynamicQrUrl, setDynamicQrUrl] = useState('');
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [uploadedQrUrl]);

  const upiUri =
    effectiveMode === 'dynamic' && isValidUpiId(upiConfig.upiId)
      ? buildUpiPaymentUri({
          upiId: upiConfig.upiId,
          beneficiaryName: upiConfig.beneficiaryName || 'GYM REVOLUTION',
          amountInr: typeof amountInr === 'number' && amountInr > 0 ? amountInr : 0,
          transactionRef,
          description: (description || upiConfig.description || 'GYM REVOLUTION Membership').slice(
            0,
            80
          ),
        })
      : '';

  useEffect(() => {
    let active = true;
    if (!upiUri) {
      setDynamicQrUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 320,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDynamicQrUrl(url);
      })
      .catch(() => {
        if (active) setDynamicQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const dim = SIZE_MAP[size];
  const caption =
    upiConfig.paymentQrLabel?.trim() ||
    (effectiveMode === 'uploaded'
      ? `Scan to pay ${upiConfig.beneficiaryName || 'GYM REVOLUTION'}`
      : effectiveMode === 'dynamic'
      ? 'Scan with GPay / PhonePe / Paytm / BHIM'
      : 'Reserved blank space for receiving payment QR');

  // 1. Uploaded Owner QR Image
  if (effectiveMode === 'uploaded' && uploadedQrUrl && !imageError) {
    return (
      <div className={`flex flex-col items-center text-center ${className}`}>
        <div
          className={`rounded-2xl bg-white p-2.5 shadow-lg border border-neutral-200 flex items-center justify-center ${dim.box}`}
        >
          <img
            src={uploadedQrUrl}
            alt={`Payment receiving QR for ${upiConfig.beneficiaryName || 'GYM REVOLUTION'}`}
            onError={() => setImageError(true)}
            className={`${dim.img} object-contain`}
          />
        </div>
        {showCaption && (
          <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] max-w-[220px]">
            {caption}
          </p>
        )}
      </div>
    );
  }

  // 2. Dynamic UPI ID QR Code
  if (effectiveMode === 'dynamic' && dynamicQrUrl) {
    return (
      <div className={`flex flex-col items-center text-center ${className}`}>
        <div
          className={`rounded-2xl bg-white p-2.5 shadow-lg border border-neutral-200 flex items-center justify-center ${dim.box}`}
        >
          <img
            src={dynamicQrUrl}
            alt={`Direct UPI QR for ${upiConfig.beneficiaryName || 'GYM REVOLUTION'}`}
            className={`${dim.img} object-contain`}
          />
        </div>
        {showCaption && (
          <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3] max-w-[220px]">
            {caption}
          </p>
        )}
      </div>
    );
  }

  // 3. Intentional Blank Reserved Space for Payment Receiving QR
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <div
        className={`relative rounded-2xl border-2 border-dashed border-[#3F3F46] bg-[#121214] p-4 flex flex-col items-center justify-center text-center gap-2 ${dim.box}`}
      >
        {/* Corner alignment guides */}
        <span className="absolute top-2.5 left-2.5 h-3.5 w-3.5 border-t-2 border-l-2 border-[#DC2626]/70 rounded-tl-sm" />
        <span className="absolute top-2.5 right-2.5 h-3.5 w-3.5 border-t-2 border-r-2 border-[#DC2626]/70 rounded-tr-sm" />
        <span className="absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[#DC2626]/70 rounded-bl-sm" />
        <span className="absolute bottom-2.5 right-2.5 h-3.5 w-3.5 border-b-2 border-r-2 border-[#DC2626]/70 rounded-br-sm" />

        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2C2C30] bg-[#1A1A1E] text-[#71717A]">
          <QrCode className="h-5 w-5" />
        </div>
        <div className="space-y-0.5 px-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#E4E4E7]">
            Payment QR Space
          </p>
          <p className="text-[10px] leading-snug text-[#8E8E93]">
            Blank slot ready for receiving QR
          </p>
        </div>

        {onEditClick && (
          <button
            type="button"
            onClick={onEditClick}
            className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white cursor-pointer transition-colors"
          >
            <Upload className="h-3 w-3" />
            <span>{editLabel}</span>
          </button>
        )}
      </div>

      {showCaption && (
        <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#8E8E93] max-w-[220px]">
          {caption}
        </p>
      )}
    </div>
  );
};
