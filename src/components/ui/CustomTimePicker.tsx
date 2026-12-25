/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Clock } from 'lucide-react';

interface CustomTimePickerProps {
  value: string; // HH:mm (24-hour)
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  align?: 'left' | 'right';
  placement?: 'down' | 'up';
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
}

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['AM', 'PM'] as const;
type Period = (typeof PERIODS)[number];

interface ParsedTime {
  hour12: string; // '01'..'12'
  minute: string; // '00'..'59'
  period: Period;
}

function parseHm(value: string): ParsedTime | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h24 = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h24) || Number.isNaN(m) || h24 < 0 || h24 > 23 || m < 0 || m > 59) {
    return null;
  }
  const period: Period = h24 >= 12 ? 'PM' : 'AM';
  const h12Num = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    hour12: String(h12Num).padStart(2, '0'),
    minute: String(m).padStart(2, '0'),
    period,
  };
}

function toHm(hour12: string, minute: string, period: Period): string {
  const h12Num = Number(hour12);
  let h24 = h12Num % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${minute}`;
}

function formatDisplay(value: string): string {
  const parsed = parseHm(value);
  if (!parsed) return '';
  return `${parsed.hour12}:${parsed.minute} ${parsed.period}`;
}

export const CustomTimePicker: React.FC<CustomTimePickerProps> = ({
  value,
  onChange,
  placeholder = '--:-- --',
  ariaLabel = 'Choose time',
  id,
  align = 'left',
  placement = 'down',
  disabled = false,
  allowClear = false,
  className = '',
}) => {
  const generatedId = useId();
  const dialogId = `${id || generatedId}-timepicker`;
  const shouldReduceMotion = useReducedMotion();

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minListRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const parsed = useMemo(() => parseHm(value), [value]);
  const activeHour = parsed?.hour12 ?? '09';
  const activeMinute = parsed?.minute ?? '00';
  const activePeriod: Period = parsed?.period ?? 'AM';

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const scrollSelected = (list: HTMLDivElement | null, attr: string) => {
        if (!list) return;
        const el = list.querySelector<HTMLButtonElement>(`[data-value="${attr}"]`);
        if (!el) return;
        const target = el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2;
        list.scrollTop = Math.max(0, target);
      };
      scrollSelected(hourListRef.current, activeHour);
      scrollSelected(minListRef.current, activeMinute);
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const updatePart = (next: Partial<ParsedTime>) => {
    const h = next.hour12 ?? activeHour;
    const m = next.minute ?? activeMinute;
    const p = next.period ?? activePeriod;
    onChange(toHm(h, m, p));
  };

  return (
    <div ref={containerRef} className={`relative inline-block w-full ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full h-9 inline-flex items-center justify-between gap-2 rounded-lg border bg-[#101010] px-3 text-xs font-medium tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/40 disabled:opacity-50 disabled:cursor-not-allowed ${
          open ? 'border-[#DC2626] text-white' : 'border-[#2E2E2E] text-white hover:border-[#444444]'
        }`}
      >
        <span className={value ? 'text-white' : 'text-[#737373]'}>
          {value ? formatDisplay(value) : placeholder}
        </span>
        <Clock
          strokeWidth={1.75}
          className={`h-3.5 w-3.5 shrink-0 transition-colors ${
            open ? 'text-white' : 'text-[#8A8A8A]'
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={dialogId}
            role="dialog"
            aria-label={ariaLabel}
            initial={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 0, y: placement === 'up' ? 8 : -8, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: placement === 'up' ? 6 : -6, scale: 0.97 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            style={{ transformOrigin: placement === 'up' ? 'bottom center' : 'top center' }}
            className={`absolute z-50 w-[212px] rounded-xl border border-[#2E2E2E] bg-[#161616] p-2.5 shadow-2xl shadow-black/80 ${
              placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            } ${align === 'right' ? 'right-0' : 'left-0'}`}
          >
            {/* Column Headers */}
            <div className="grid grid-cols-3 gap-1.5 mb-1.5 pb-1.5 border-b border-[#242424] text-center text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6E6E6E]">
              <span>Hr</span>
              <span>Min</span>
              <span>Period</span>
            </div>

            {/* 3-Column Dark Scroll Picker */}
            <div className="grid grid-cols-3 gap-1.5">
              {/* Hours */}
              <div
                ref={hourListRef}
                role="listbox"
                aria-label="Hour"
                className="gr-dark-scroll h-[196px] overflow-y-auto space-y-0.5 pr-0.5"
              >
                {HOURS_12.map((h) => {
                  const isSelected = h === activeHour && Boolean(parsed);
                  return (
                    <button
                      key={h}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-value={h}
                      onClick={() => updatePart({ hour12: h })}
                      className={`h-8 w-full rounded-lg text-xs tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/60 ${
                        isSelected
                          ? 'bg-[#DC2626] text-white font-semibold'
                          : 'text-[#E5E5E5] hover:bg-[#242424] hover:text-white'
                      }`}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>

              {/* Minutes */}
              <div
                ref={minListRef}
                role="listbox"
                aria-label="Minute"
                className="gr-dark-scroll h-[196px] overflow-y-auto space-y-0.5 pr-0.5 border-x border-[#222222] px-1"
              >
                {MINUTES_60.map((m) => {
                  const isSelected = m === activeMinute && Boolean(parsed);
                  return (
                    <button
                      key={m}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-value={m}
                      onClick={() => updatePart({ minute: m })}
                      className={`h-8 w-full rounded-lg text-xs tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/60 ${
                        isSelected
                          ? 'bg-[#DC2626] text-white font-semibold'
                          : 'text-[#E5E5E5] hover:bg-[#242424] hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>

              {/* AM / PM */}
              <div
                role="listbox"
                aria-label="AM or PM"
                className="flex flex-col gap-1"
              >
                {PERIODS.map((p) => {
                  const isSelected = p === activePeriod && Boolean(parsed);
                  return (
                    <button
                      key={p}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => updatePart({ period: p })}
                      className={`h-8 w-full rounded-lg text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/60 ${
                        isSelected
                          ? 'bg-[#DC2626] text-white'
                          : 'text-[#E5E5E5] hover:bg-[#242424] hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="mt-2.5 pt-2 border-t border-[#242424] flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em]">
              {allowClear ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className="text-[#8A8A8A] hover:text-white transition-colors cursor-pointer"
                >
                  Clear
                </button>
              ) : (
                <span className="text-[10px] text-[#737373] font-medium normal-case tabular-nums">
                  {value ? formatDisplay(value) : 'Select time'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!parsed) {
                    onChange(toHm(activeHour, activeMinute, activePeriod));
                  }
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="text-[#EF4444] hover:text-[#FCA5A5] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
