import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useReducedMotion } from 'motion/react';
import { resolveWebsiteAssetUrl } from '../../../../lib/websiteAssets';
import { WebsiteProgramItem } from '../../../../types/website';

export interface TrainingProgramsCarouselHandle {
  prev: () => void;
  next: () => void;
}

interface TrainingProgramsCarouselProps {
  programs: WebsiteProgramItem[];
  editorMode?: boolean;
  intervalMs?: number;
}

export const TrainingProgramsCarousel = forwardRef<
  TrainingProgramsCarouselHandle,
  TrainingProgramsCarouselProps
>(({ programs, editorMode = false, intervalMs = 2000 }, ref) => {
  const shouldReduceMotion = useReducedMotion();
  const viewportRef = useRef<HTMLDivElement>(null);
  const count = programs.length;

  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const [animated, setAnimated] = useState(true);
  const [resetTick, setResetTick] = useState(0);
  const [layout, setLayout] = useState<{ cardWidth: number; gap: number; visible: number }>({
    cardWidth: 360,
    gap: 24,
    visible: 3,
  });

  const canLoop = count > 1 && !editorMode && !shouldReduceMotion;

  // Measure viewport and compute exact pixel card width so seamless wrap has zero drift
  const measure = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const width = el.clientWidth;
    if (width <= 0) return;

    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;
    const gap = isMobile ? 16 : 24;
    const visible = isMobile ? 1 : isTablet ? 2 : 3;
    const cardWidth = isMobile
      ? width * 0.86
      : (width - gap * (visible - 1)) / visible;

    setLayout((prev) =>
      Math.abs(prev.cardWidth - cardWidth) < 0.5 &&
      prev.gap === gap &&
      prev.visible === visible
        ? prev
        : { cardWidth, gap, visible }
    );
  }, []);

  useLayoutEffect(() => {
    measure();
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  // Reset index safely if program count shrinks
  useEffect(() => {
    setIndex(0);
    setAnimated(true);
  }, [count]);

  const stepPx = layout.cardWidth + layout.gap;
  const shouldAutoSlide = canLoop && count > layout.visible;

  const enableTransitionNextFrame = useCallback(() => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setAnimated(true);
      });
    });
  }, []);

  const next = useCallback(() => {
    if (count <= 1) return;
    setResetTick((t) => t + 1);
    setAnimated(true);
    setIndex((prev) => (prev >= count ? count : prev + 1));
  }, [count]);

  const prev = useCallback(() => {
    if (count <= 1) return;
    setResetTick((t) => t + 1);
    if (index <= 0) {
      // Jump instantaneously to the matching clone at `count`, then glide left to `count - 1`
      setAnimated(false);
      setIndex(count);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setAnimated(true);
          setIndex(count - 1);
        });
      });
    } else {
      setAnimated(true);
      setIndex((curr) => curr - 1);
    }
  }, [count, index]);

  useImperativeHandle(ref, () => ({ prev, next }), [prev, next]);

  // Auto-advance seamlessly forward every `intervalMs` (default 2s)
  useEffect(() => {
    if (!shouldAutoSlide || paused) return;
    const timer = window.setInterval(() => {
      setAnimated(true);
      setIndex((curr) => (curr >= count ? curr : curr + 1));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [shouldAutoSlide, paused, intervalMs, count, resetTick]);

  // Invisible seamless wrap when finishing slide onto cloned first card
  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    if (count > 1 && index >= count) {
      setAnimated(false);
      setIndex(index % count);
      enableTransitionNextFrame();
    }
  };

  // Duplicate items once for seamless infinite forward/backward scrolling
  const renderedItems = canLoop ? [...programs, ...programs] : programs;

  // Static clean layout fallback for editorMode / reduced-motion / single item
  if (!canLoop) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {programs.map((program) => (
          <div
            key={program.id}
            className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[260px] sm:min-h-[300px] flex flex-col justify-between p-4 sm:p-space-lg transition-all duration-200 hover:border-[#DC2626]/70"
          >
            <img
              alt={program.imageAlt || program.title}
              className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
              src={resolveWebsiteAssetUrl(program.imageUrl)}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
            <div className="relative z-10">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                <span className="material-symbols-outlined text-[18px] sm:text-[22px]">
                  {program.icon || 'fitness_center'}
                </span>
              </div>
              <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                {program.title}
              </h3>
              <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                {program.summary}
              </p>
            </div>
            <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
              <span>{program.tag || program.category}</span>
              <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                arrow_forward
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      className="overflow-hidden py-1 -my-1"
    >
      <div
        onTransitionEnd={handleTransitionEnd}
        style={{
          gap: `${layout.gap}px`,
          transform: `translate3d(-${index * stepPx}px, 0, 0)`,
          transition: animated
            ? 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
        className="flex will-change-transform"
      >
        {renderedItems.map((program, idx) => (
          <div
            key={`${program.id}_${idx}`}
            aria-hidden={idx >= count}
            style={{ width: `${layout.cardWidth}px` }}
            className="relative rounded-xl overflow-hidden border border-outline-variant/30 group shadow-xl min-h-[260px] sm:min-h-[300px] flex flex-col justify-between p-4 sm:p-space-lg transition-colors duration-200 hover:border-[#DC2626]/70 shrink-0"
          >
            <img
              alt={program.imageAlt || program.title}
              draggable={false}
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.15] group-hover:scale-105 transition-transform duration-500"
              src={resolveWebsiteAssetUrl(program.imageUrl)}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35 pointer-events-none" />
            <div className="relative z-10">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-black/60 border border-white/10 flex items-center justify-center shrink-0 mb-3 sm:mb-6 text-[#DC2626]">
                <span className="material-symbols-outlined text-[18px] sm:text-[22px]">
                  {program.icon || 'fitness_center'}
                </span>
              </div>
              <h3 className="font-headline-sm text-sm sm:text-headline-sm uppercase text-white tracking-wide mb-1 sm:mb-2 font-bold">
                {program.title}
              </h3>
              <p className="text-[11px] sm:text-body-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                {program.summary}
              </p>
            </div>
            <div className="relative z-10 pt-3 sm:pt-4 border-t border-white/15 flex items-center justify-between text-[10px] sm:text-label-sm uppercase tracking-wider text-gray-300">
              <span>{program.tag || program.category}</span>
              <span className="material-symbols-outlined text-[#DC2626] text-[16px] sm:text-[18px] transition-transform duration-150 group-hover:translate-x-1">
                arrow_forward
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

TrainingProgramsCarousel.displayName = 'TrainingProgramsCarousel';
