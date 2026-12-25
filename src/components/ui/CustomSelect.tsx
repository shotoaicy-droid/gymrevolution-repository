/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<CustomSelectOption<T>>;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  align?: 'left' | 'right';
  placement?: 'down' | 'up';
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
  menuClassName?: string;
}

export function CustomSelect<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  ariaLabel,
  id,
  align = 'left',
  placement = 'down',
  size = 'sm',
  disabled = false,
  className = '',
  menuClassName = '',
}: CustomSelectProps<T>) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;
  const shouldReduceMotion = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const openMenu = () => {
    if (disabled) return;
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      buttonRef.current?.focus();
    }
  };

  const selectOption = (opt: CustomSelectOption<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  const moveHighlight = (delta: number) => {
    if (options.length === 0) return;
    let next = highlightedIndex < 0 ? (delta > 0 ? 0 : options.length - 1) : highlightedIndex;
    for (let step = 0; step < options.length; step++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next].disabled) {
        setHighlightedIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveHighlight(1);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveHighlight(-1);
        }
        break;
      case 'Home':
        if (open) {
          event.preventDefault();
          const first = options.findIndex((o) => !o.disabled);
          if (first >= 0) setHighlightedIndex(first);
        }
        break;
      case 'End':
        if (open) {
          event.preventDefault();
          for (let i = options.length - 1; i >= 0; i--) {
            if (!options[i].disabled) {
              setHighlightedIndex(i);
              break;
            }
          }
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!open) {
          openMenu();
        } else if (highlightedIndex >= 0 && options[highlightedIndex]) {
          selectOption(options[highlightedIndex]);
        }
        break;
      case 'Escape':
        if (open) {
          event.preventDefault();
          closeMenu(true);
        }
        break;
      case 'Tab':
        if (open) {
          setOpen(false);
        }
        break;
      default:
        break;
    }
  };

  const triggerHeight = size === 'md' ? 'h-10' : 'h-9';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`w-full ${triggerHeight} inline-flex items-center justify-between gap-2.5 rounded-lg border bg-[#101010] px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]/40 disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? 'border-[#DC2626] text-white'
            : 'border-[#2E2E2E] text-white hover:border-[#444444]'
        }`}
      >
        <span className={selectedOption ? 'truncate text-white' : 'truncate text-[#737373]'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          strokeWidth={1.75}
          className={`h-3.5 w-3.5 shrink-0 text-[#8A8A8A] transition-transform duration-200 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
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
                : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
            }
            style={{ transformOrigin: placement === 'up' ? 'bottom center' : 'top center' }}
            className={`absolute z-50 min-w-full w-max max-w-[min(460px,calc(100vw-2rem))] max-h-60 overflow-y-auto rounded-xl border border-[#2E2E2E] bg-[#161616] p-1 shadow-2xl shadow-black/75 focus:outline-none ${
              placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            } ${
              align === 'right' ? 'right-0' : 'left-0'
            } ${menuClassName}`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setHighlightedIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(opt);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs transition-colors select-none ${
                    opt.disabled
                      ? 'opacity-40 cursor-not-allowed text-[#737373]'
                      : isSelected
                      ? 'bg-[#DC2626]/15 text-white font-semibold cursor-pointer'
                      : isHighlighted
                      ? 'bg-[#232323] text-white cursor-pointer'
                      : 'text-[#D4D4D4] hover:bg-[#232323] hover:text-white cursor-pointer'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="block truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="block text-[11px] font-normal text-[#8A8A8A] truncate">
                        {opt.description}
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <Check
                      strokeWidth={2}
                      className="h-3.5 w-3.5 shrink-0 text-[#EF4444]"
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
