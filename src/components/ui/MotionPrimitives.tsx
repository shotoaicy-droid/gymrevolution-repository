/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';

export const GR_EASE = [0.16, 1, 0.3, 1] as const;

export const GR_TIMING = {
  micro: 0.14,
  fast: 0.18,
  base: 0.24,
  section: 0.28,
} as const;

/**
 * Returns hover/tap motion props for interactive controls.
 * Strictly suppresses motion when disabled or when the user prefers reduced motion.
 */
export function useInteractiveMotion(disabled?: boolean) {
  const prefersReduced = useReducedMotion();
  const active = !disabled && !prefersReduced;
  return {
    whileHover: active ? { y: -1 } : undefined,
    whileTap: active ? { scale: 0.98 } : undefined,
    transition: { duration: GR_TIMING.micro, ease: GR_EASE },
  };
}

interface MotionButtonProps extends HTMLMotionProps<'button'> {
  disableLift?: boolean;
}

export const MotionButton: React.FC<MotionButtonProps> = ({
  disabled,
  disableLift = false,
  className = '',
  children,
  ...rest
}) => {
  const prefersReduced = useReducedMotion();
  const interactive = !disabled && !prefersReduced;

  return (
    <motion.button
      disabled={disabled}
      whileHover={interactive && !disableLift ? { y: -1 } : undefined}
      whileTap={interactive ? { scale: 0.98 } : undefined}
      transition={{ duration: GR_TIMING.micro, ease: GR_EASE }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
};

interface MotionPageSectionProps {
  children: React.ReactNode;
  className?: string;
  sectionKey?: string;
}

/**
 * Subtle fade + slight upward glide for section and tab transitions.
 */
export const MotionPageSection: React.FC<MotionPageSectionProps> = ({
  children,
  className = '',
  sectionKey,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      key={sectionKey}
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={{ duration: GR_TIMING.section, ease: GR_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface MotionModalShellProps {
  open: boolean;
  onClose?: () => void;
  busy?: boolean;
  zIndexClass?: string;
  maxWidthClass?: string;
  scrollable?: boolean;
  ariaLabelledBy?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

/**
 * Unified modal overlay + dialog container with smooth fade & restrained scale.
 */
export const MotionModalShell: React.FC<MotionModalShellProps> = ({
  open,
  onClose,
  busy = false,
  zIndexClass = 'z-50',
  maxWidthClass = 'max-w-lg',
  scrollable = false,
  ariaLabelledBy,
  panelClassName = 'rounded-2xl border border-[#303030] bg-[#181818] shadow-2xl',
  children,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
          onClick={() => {
            if (!busy && onClose) onClose();
          }}
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 ${
            scrollable ? 'overflow-y-auto' : ''
          }`}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: GR_TIMING.base, ease: GR_EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidthClass} ${scrollable ? 'my-auto' : ''} ${panelClassName}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface MotionAlertBannerProps {
  visible: boolean;
  bannerKey?: string;
  className?: string;
  role?: string;
  children: React.ReactNode;
}

/**
 * Smooth appearance & dismissal for inline validation errors, warnings, and confirmations.
 */
export const MotionAlertBanner: React.FC<MotionAlertBannerProps> = ({
  visible,
  bannerKey = 'alert',
  className = '',
  role,
  children,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key={bannerKey}
          role={role}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: GR_TIMING.fast, ease: GR_EASE }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface AnimatedStatNumberProps {
  value: number;
  className?: string;
}

/**
 * Smoothly animates numeric occupancy/KPI updates without layout shift.
 */
export const AnimatedStatNumber: React.FC<AnimatedStatNumberProps> = ({
  value,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    const from = prevValueRef.current;
    const to = value;
    prevValueRef.current = value;

    if (from === to || prefersReduced) {
      setDisplayValue(to);
      return;
    }

    const durationMs = 280;
    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplayValue(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplayValue(to);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, prefersReduced]);

  return (
    <span className={`tabular-nums inline-block ${className}`}>
      {displayValue}
    </span>
  );
};

interface AnimatedStatusBadgeProps {
  statusKey: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Subtle color & text transition for status badges without flashing or layout shifts.
 */
export const AnimatedStatusBadge: React.FC<AnimatedStatusBadgeProps> = ({
  statusKey,
  className = '',
  children,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <span className={`transition-colors duration-200 ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={statusKey}
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -2 }}
          transition={{ duration: 0.15, ease: GR_EASE }}
          className="inline-flex items-center gap-1"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};
