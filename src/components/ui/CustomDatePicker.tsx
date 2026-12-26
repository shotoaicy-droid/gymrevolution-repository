/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface CustomDatePickerProps {
  value: string; // YYYY-MM-DD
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

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function parseYmd(ymd: string): Date | null {
  if (!ymd) return null;
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplay(ymd: string): string {
  const dt = parseYmd(ymd);
  if (!dt) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

export const CustomDatePicker: React.FC<CustomDatePickerProps> = ({
  value,
  onChange,
  placeholder = 'DD/MM/YYYY',
  ariaLabel = 'Choose date',
  id,
  align = 'left',
  placement = 'down',
  disabled = false,
  allowClear = false,
  className = '',
}) => {
  const generatedId = useId();
  const dialogId = `${id || generatedId}-calendar`;
  const shouldReduceMotion = useReducedMotion();

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => parseYmd(value), [value]);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayYmd = useMemo(() => toYmd(today), [today]);

  const [viewYear, setViewYear] = useState(() => (selectedDate || today).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (selectedDate || today).getMonth());

  useEffect(() => {
    if (!open) return;
    const base = parseYmd(value) || today;
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
  }, [open, value, today]);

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

  const monthLabel = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });
  }, [viewYear, viewMonth]);

  const cells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const list: Array<{ ymd: string; day: number; inMonth: boolean }> = [];

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dt = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
      list.push({ ymd: toYmd(dt), day: dt.getDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      list.push({ ymd: toYmd(dt), day: d, inMonth: true });
    }
    while (list.length < 42) {
      const nextDay = list.length - (firstDayOfWeek + daysInMonth) + 1;
      const dt = new Date(viewYear, viewMonth + 1, nextDay);
      list.push({ ymd: toYmd(dt), day: dt.getDate(), inMonth: false });
    }
    return list;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  const handlePick = (ymd: string) => {
    onChange(ymd);
    setOpen(false);
    triggerRef.current?.focus();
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
        <Calendar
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
            className={`absolute z-50 w-[264px] rounded-xl border border-[#2E2E2E] bg-[#161616] p-3 shadow-2xl shadow-black/80 ${
              placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            } ${align === 'right' ? 'right-0' : 'left-0'}`}
          >
            {/* Month Header */}
            <div className="flex items-center justify-between mb-2.5 px-0.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A3A3A3] hover:text-white hover:bg-[#242424] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <span className="text-xs font-semibold text-white tracking-tight">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#A3A3A3] hover:text-white hover:bg-[#242424] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 mb-1">
              {WEEKDAYS.map((day) => (
                <span
                  key={day}
                  className="text-center text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6E6E6E] py-1"
                >
                  {day}
                </span>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-0.5">
              {cells.map((cell) => {
                const isSelected = cell.ymd === value;
                const isToday = cell.ymd === todayYmd;
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => handlePick(cell.ymd)}
                    className={`h-8 w-full rounded-lg text-xs tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/60 ${
                      isSelected
                        ? 'bg-[#DC2626] text-white font-semibold'
                        : isToday
                        ? 'text-white font-semibold ring-1 ring-inset ring-[#EF4444]/60 hover:bg-[#242424]'
                        : cell.inMonth
                        ? 'text-[#E5E5E5] hover:bg-[#242424] hover:text-white'
                        : 'text-[#525252] hover:bg-[#202020] hover:text-[#A3A3A3]'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Footer Actions */}
            <div className="mt-2.5 pt-2.5 border-t border-[#262626] flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em]">
              {allowClear ? (
                <button
                  type="button"
                  onClick={() => handlePick('')}
                  className="text-[#8A8A8A] hover:text-white transition-colors cursor-pointer"
                >
                  Clear
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => handlePick(todayYmd)}
                className="text-[#EF4444] hover:text-[#FCA5A5] transition-colors cursor-pointer"
              >
                Today
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
