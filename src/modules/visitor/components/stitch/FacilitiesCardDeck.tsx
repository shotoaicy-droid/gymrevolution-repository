import React, { useMemo, useRef, useState } from 'react';
import {
  MotionValue,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { resolveWebsiteAssetUrl } from '../../../../lib/websiteAssets';
import { WebsiteFacilityCard } from '../../../../types/website';

interface FacilitiesCardDeckProps {
  items: WebsiteFacilityCard[];
  eyebrow: string;
  title: string;
  subtitle: string;
  disclaimerText: string;
  ctaLabel: string;
  onCtaClick: () => void;
  editorMode?: boolean;
}

function resolveFacilityFallbackImage(title: string): string {
  if (/machine|plate-loaded|pin-loaded/i.test(title)) {
    return '/src/assets/images/facility_strength_machines.jpg';
  }
  if (/free\s*weight|dumbbell|barbell/i.test(title)) {
    return '/src/assets/images/facility_interior_1795614768565.jpg';
  }
  if (/cardio|treadmill|elliptical/i.test(title)) {
    return '/src/assets/images/facility_cardio_zone.jpg';
  }
  if (/functional|crossfit|turf/i.test(title)) {
    return '/src/assets/images/facility_functional_turf.jpg';
  }
  if (/wellness|environment|steam|sauna|climate/i.test(title)) {
    return '/src/assets/images/facility_wellness_sauna.jpg';
  }
  if (/training|service|personal/i.test(title)) {
    return '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (1).jpeg';
  }
  return '';
}

function resolveFacilityIcon(title: string): string {
  if (/machine|plate-loaded/i.test(title)) return 'hardware';
  if (/free\s*weight|dumbbell|barbell/i.test(title)) return 'fitness_center';
  if (/cardio|treadmill|elliptical/i.test(title)) return 'directions_run';
  if (/functional|crossfit|turf/i.test(title)) return 'bolt';
  if (/wellness|environment|steam|sauna|climate/i.test(title)) return 'hot_tub';
  if (/training|service|personal/i.test(title)) return 'groups';
  return 'fitness_center';
}

interface CardVisualProps {
  item: WebsiteFacilityCard;
  index: number;
  total: number;
  depthScrimOpacity?: MotionValue<number>;
  accentOpacity?: MotionValue<number>;
  isStatic?: boolean;
  onNext?: () => void;
}

const FacilityCardSurface: React.FC<CardVisualProps> = React.memo(({
  item,
  index,
  total,
  depthScrimOpacity,
  accentOpacity,
  isStatic = false,
  onNext,
}) => {
  const imageUrl =
    resolveWebsiteAssetUrl(item.imageUrl) ||
    resolveWebsiteAssetUrl(resolveFacilityFallbackImage(item.title));
  const iconName = resolveFacilityIcon(item.title);
  const isDarkGradedCard =
    item.id === 'fac-6' || /training\s*&\s*services/i.test(item.title || '');

  return (
    <div className="group relative flex h-full w-full flex-col overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#161515] p-4 sm:p-6 shadow-[0_18px_36px_-18px_rgba(0,0,0,0.85)] transition-colors duration-300 hover:border-[#DC2626]/50">
      {/* Subtle top-to-bottom tonal surface gradient (always opaque to prevent text bleed) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1E1C1C] via-[#151414] to-[#100F0F]"
      />

      {/* Active crimson top hairline — smoothly driven by scroll progress */}
      <motion.div
        aria-hidden="true"
        style={isStatic ? { opacity: 1 } : { opacity: accentOpacity }}
        className="pointer-events-none absolute inset-x-6 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#DC2626] to-transparent"
      />

      {/* Card content */}
      <div className="relative z-10 flex h-full flex-col">
        {/* Top utility row: icon badge + circular arrow */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[999px] border border-white/10 bg-[#222020] text-[#DC2626]">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              {iconName}
            </span>
          </span>

          <button
            type="button"
            onClick={onNext}
            disabled={!onNext}
            aria-label={index < total - 1 ? 'Next facility card' : 'Back to first facility card'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[999px] border border-white/15 bg-white/[0.08] text-white transition-colors duration-200 hover:border-[#DC2626] hover:bg-[#DC2626] cursor-pointer disabled:opacity-40 disabled:cursor-default"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            >
              north_east
            </span>
          </button>
        </div>

        {/* Centered bold display title */}
        <h3 className="mt-2 mb-3 sm:mt-3 sm:mb-4 font-headline-lg text-[20px] sm:text-[26px] leading-[1.08] font-bold uppercase tracking-wide text-white text-center text-balance">
          {item.title}
        </h3>

        {/* Framed 16:10 photo with smooth B&W -> color hover reveal */}
        <div className="relative w-full aspect-[16/10] overflow-hidden rounded-[16px] bg-[#0B0B0B] border border-white/[0.08]">
          {imageUrl ? (
            <>
              <img
                src={imageUrl}
                alt={item.imageAlt || item.title}
                draggable={false}
                decoding="async"
                className={`h-full w-full object-cover scale-100 transition-[filter,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05] ${
                  isDarkGradedCard
                    ? 'object-[50%_20%] grayscale brightness-[0.52] contrast-[1.24] group-hover:grayscale-[15%] group-hover:brightness-[0.65] group-hover:contrast-[1.18]'
                    : 'object-center grayscale group-hover:grayscale-0'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 transition-opacity duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isDarkGradedCard
                    ? 'bg-gradient-to-t from-[#070707]/95 via-[#090909]/45 to-[#090909]/70 opacity-95 group-hover:opacity-80'
                    : 'bg-gradient-to-t from-[#0A0A0A]/75 via-[#0A0A0A]/15 to-transparent opacity-80 group-hover:opacity-25'
                }`}
              />
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1A1A1A] via-[#111111] to-[#0A0A0A]">
              <span className="material-symbols-outlined text-[32px] text-[#DC2626]">
                {iconName}
              </span>
            </div>
          )}

          {/* Overlaid pill badge (solid translucent dark — avoids expensive backdrop-blur inside rotating cards) */}
          {item.tag && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
              <span className="inline-flex items-center gap-1.5 rounded-[999px] border border-white/20 bg-[#0A0A0A]/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
                <span className="h-1.5 w-1.5 rounded-[999px] bg-[#DC2626]" aria-hidden="true" />
                {item.tag}
              </span>
            </div>
          )}
        </div>

        {/* Description */}
        <p className="mt-4 flex-1 text-center font-body-sm text-[12px] sm:text-[13px] leading-relaxed text-[#C4C7C7] line-clamp-3">
          {item.description}
        </p>

        {/* Minimal footer hint */}
        <div className="mt-4 flex items-center justify-center border-t border-white/[0.07] pt-3">
          <span className="text-[10px] font-label-sm uppercase tracking-[0.14em] text-white/55 transition-colors duration-200 group-hover:text-[#EF4444]">
            Hover for color
          </span>
        </div>
      </div>

      {/* Compositor-only depth dimming overlay for cards stacked behind the active card.
          Keeps cards 100% solid opaque so text from lower cards never bleeds through. */}
      {!isStatic && depthScrimOpacity && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: depthScrimOpacity }}
          className="pointer-events-none absolute inset-0 z-20 rounded-[24px] bg-[#0B0B0B]"
        />
      )}
    </div>
  );
});

interface AnimatedDeckCardProps {
  item: WebsiteFacilityCard;
  index: number;
  total: number;
  smoothProgress: MotionValue<number>;
  isActive: boolean;
  onSelectIndex: (idx: number) => void;
}

const AnimatedDeckCard: React.FC<AnimatedDeckCardProps> = React.memo(({
  item,
  index,
  total,
  smoothProgress,
  isActive,
  onSelectIndex,
}) => {
  const maxStep = Math.max(total - 1, 1);
  const swipeDir = index % 2 === 0 ? -1 : 1;

  // Continuous signed distance from the currently focused card:
  //   0  -> active front card
  //  >0  -> waiting behind in the fanned stack
  //  <0  -> peeling smoothly away off the top of the deck
  const cardProgress = useTransform(smoothProgress, (p) => index - p * maxStep);

  const rotate = useTransform(
    cardProgress,
    [-1, -0.5, 0, 1, 2, 3, 4],
    [swipeDir * 14, swipeDir * 7, 0, swipeDir * 6.5, -swipeDir * 7.5, swipeDir * 11, -swipeDir * 13]
  );

  const x = useTransform(
    cardProgress,
    [-1, -0.5, 0, 1, 2, 3, 4],
    [swipeDir * 240, swipeDir * 115, 0, swipeDir * 22, -swipeDir * 24, swipeDir * 28, -swipeDir * 30]
  );

  const y = useTransform(
    cardProgress,
    [-1, -0.5, 0, 1, 2, 3, 4],
    [110, 42, 0, 12, 22, 32, 40]
  );

  const scale = useTransform(
    cardProgress,
    [-1, 0, 1, 2, 3, 4],
    [0.94, 1, 0.945, 0.89, 0.835, 0.79]
  );

  // Stay 100% solid while active and during most of the exit arc (zero ghosting/bleed-through)
  const opacity = useTransform(
    cardProgress,
    [-1, -0.62, 0, 1, 2, 3, 3.85],
    [0, 1, 1, 1, 0.92, 0.65, 0]
  );

  // Darken cards deeper in the stack smoothly instead of making them see-through
  const depthScrimOpacity = useTransform(
    cardProgress,
    [-1, 0, 1, 2, 3],
    [0.12, 0, 0.38, 0.62, 0.8]
  );

  const accentOpacity = useTransform(cardProgress, [-0.5, 0, 0.6], [0.4, 1, 0.25]);

  // Fixed natural deck z-order: Card 0 is ALWAYS physically on top of Card 1, etc.
  // Eliminates all mid-scroll z-index popping and flickering.
  const staticZIndex = total - index;

  return (
    <motion.div
      style={{
        rotate,
        x,
        y,
        scale,
        opacity,
        zIndex: staticZIndex,
        pointerEvents: isActive ? 'auto' : 'none',
        transformOrigin: 'center 75%',
      }}
      className="absolute inset-0 will-change-transform"
    >
      <FacilityCardSurface
        item={item}
        index={index}
        total={total}
        depthScrimOpacity={depthScrimOpacity}
        accentOpacity={accentOpacity}
        onNext={isActive ? () => onSelectIndex((index + 1) % total) : undefined}
      />
    </motion.div>
  );
});

interface ScrollDrivenFacilitiesDeckProps {
  items: WebsiteFacilityCard[];
  eyebrow: string;
  title: string;
  subtitle: string;
  disclaimerText: string;
  ctaLabel: string;
  onCtaClick?: () => void;
  shouldReduceMotion: boolean | null;
}

const ScrollDrivenFacilitiesDeck: React.FC<ScrollDrivenFacilitiesDeckProps> = ({
  items,
  eyebrow,
  title,
  subtitle,
  disclaimerText,
  ctaLabel,
  onCtaClick,
  shouldReduceMotion,
}) => {
  const runwayRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const count = items.length;
  const maxStep = Math.max(count - 1, 1);

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ['start start', 'end end'],
  });

  // Snappy, critically-damped spring: silky & instant on wheel and trackpad with zero rubber-band lag
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 200,
    damping: 32,
    mass: 0.25,
    restDelta: 0.001,
  });

  // Drive activeIndex from smoothProgress so left index & interactive card match what's visually on top
  useMotionValueEvent(smoothProgress, 'change', (latest) => {
    const nextIdx = Math.min(count - 1, Math.max(0, Math.round(latest * maxStep)));
    setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
  });

  const progressBarScaleX = useTransform(smoothProgress, [0, 1], [1 / Math.max(count, 1), 1]);

  const scrollToCardIndex = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(count - 1, targetIdx));
    const el = runwayRef.current;
    if (!el || count <= 1) return;

    const rect = el.getBoundingClientRect();
    const absoluteTop = window.scrollY + rect.top;
    const scrollableDistance = el.offsetHeight - window.innerHeight;
    if (scrollableDistance <= 0) return;

    const targetScrollY = absoluteTop + (clamped / maxStep) * scrollableDistance;
    window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
  };

  const runwayHeightVh = useMemo(() => {
    if (count <= 1) return 100;
    return 100 + (count - 1) * 68;
  }, [count]);

  return (
    <div className="relative">
      {/* Scroll-driven sticky card deck runway */}
      <div
        ref={runwayRef}
        style={{ height: `${runwayHeightVh}vh` }}
        className="relative w-full"
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center pt-16 sm:pt-20">
          {/* Subtle atmospheric crimson/charcoal glow behind the stacked deck */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_48%_55%_at_68%_52%,rgba(220,38,38,0.16),transparent_72%)] lg:bg-[radial-gradient(ellipse_38%_55%_at_68%_52%,rgba(220,38,38,0.18),transparent_70%)]"
          />

          <div className="relative z-10 w-full max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin grid grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-6 lg:gap-12 items-center">
            {/* Left Column: Header + Interactive Index + Controls */}
            <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
              <div className="inline-flex items-center gap-space-sm mb-2 sm:mb-3">
                <span className="w-2 h-2 bg-[#DC2626]" />
                <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
                  {eyebrow}
                </span>
              </div>

              <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl lg:text-[46px] lg:leading-[50px] uppercase text-white tracking-tight text-balance">
                {title}
              </h2>

              <p className="hidden sm:block font-body-lg text-body-md text-on-surface-variant mt-2.5 max-w-md leading-relaxed">
                {subtitle}
              </p>

              {/* Desktop clickable facility index list (clean, no numbering) */}
              <div className="hidden lg:flex flex-col w-full max-w-md mt-7 border-t border-white/[0.08]">
                {items.map((item, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToCardIndex(idx)}
                      className={`group flex items-center justify-between gap-3 py-2.5 px-1 border-b border-white/[0.07] text-left transition-colors duration-150 cursor-pointer ${
                        isCurrent ? 'text-white' : 'text-white/45 hover:text-white/80'
                      }`}
                    >
                      <span className="font-headline-sm text-[15px] uppercase tracking-wider truncate">
                        {item.title}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-1.5 rounded-[999px] transition-all duration-150 ${
                          isCurrent ? 'w-5 bg-[#DC2626]' : 'w-1.5 bg-white/20 group-hover:bg-white/40'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Compact progress bar + prev/next controls */}
              <div className="mt-4 lg:mt-6 flex items-center gap-4 w-full max-w-[340px] lg:max-w-md">
                <div className="relative h-[2px] flex-1 bg-white/[0.12] overflow-hidden rounded-[999px]">
                  <motion.div
                    style={{ scaleX: progressBarScaleX, transformOrigin: 'left center' }}
                    className="h-full w-full bg-[#DC2626]"
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollToCardIndex(activeIndex - 1)}
                    disabled={activeIndex === 0}
                    aria-label="Previous facility card"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[999px] border border-white/15 bg-[#151515] text-white transition-all duration-200 hover:border-[#DC2626] hover:bg-[#DC2626] cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToCardIndex(activeIndex + 1)}
                    disabled={activeIndex === count - 1}
                    aria-label="Next facility card"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[999px] border border-white/15 bg-[#151515] text-white transition-all duration-200 hover:border-[#DC2626] hover:bg-[#DC2626] cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                      chevron_right
                    </span>
                  </button>
                </div>
              </div>

              <p className="mt-3 hidden sm:inline-flex items-center gap-1.5 text-[10px] font-label-sm uppercase tracking-[0.18em] text-white/40">
                <motion.span
                  aria-hidden="true"
                  animate={shouldReduceMotion ? undefined : { y: [0, 5, 0] }}
                  transition={
                    shouldReduceMotion
                      ? undefined
                      : { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className="material-symbols-outlined inline-flex text-[15px] text-[#DC2626]"
                >
                  south
                </motion.span>
                <span>Scroll to reveal next facility</span>
              </p>
            </div>

            {/* Right Column: Fanned Stacked Card Deck */}
            <div className="flex items-center justify-center py-2 sm:py-4">
              <div className="relative w-full max-w-[330px] sm:max-w-[390px] lg:max-w-[420px] h-[445px] sm:h-[505px] lg:h-[535px]">
                {items.map((item, idx) => (
                  <AnimatedDeckCard
                    key={item.id}
                    item={item}
                    index={idx}
                    total={count}
                    smoothProgress={smoothProgress}
                    isActive={idx === activeIndex}
                    onSelectIndex={scrollToCardIndex}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom facility disclaimer & tour CTA */}
      <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin pb-20 lg:pb-24">
        <div className="rounded-xl bg-[#151414] border border-white/[0.1] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 shadow-lg">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#EF4444]">
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                info
              </span>
            </span>
            <p className="font-body-md text-[13px] sm:text-sm font-medium text-white/90 leading-relaxed">
              {disclaimerText}
            </p>
          </div>
          <button
            type="button"
            onClick={onCtaClick}
            className="shrink-0 font-label-md text-xs uppercase tracking-wider text-white hover:text-[#EF4444] transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const FacilitiesCardDeck: React.FC<FacilitiesCardDeckProps> = ({
  items,
  eyebrow,
  title,
  subtitle,
  disclaimerText,
  ctaLabel,
  onCtaClick,
  editorMode = false,
}) => {
  const shouldReduceMotion = useReducedMotion();
  if (!items || items.length === 0) return null;
  const count = items.length;

  // Static clean grid fallback for CMS Editor Mode or users preferring reduced motion
  if (editorMode || shouldReduceMotion || count === 1) {
    return (
      <div className="max-w-[1440px] mx-auto px-gutter-mobile lg:px-margin py-20 lg:py-24">
        <div className="mb-12">
          <div className="flex items-center gap-space-sm mb-3">
            <span className="w-2 h-2 bg-[#DC2626]" />
            <span className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-[#DC2626]">
              {eyebrow}
            </span>
          </div>
          <h2 className="font-headline-xl text-headline-xl-mobile md:text-headline-xl uppercase text-white tracking-tight">
            {title}
          </h2>
          <p className="font-body-lg text-body-md md:text-body-lg text-on-surface-variant mt-2 max-w-xl">
            {subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item, idx) => (
            <FacilityCardSurface
              key={item.id}
              item={item}
              index={idx}
              total={count}
              isStatic
            />
          ))}
        </div>

        <div className="mt-14 rounded-xl bg-[#151414] border border-white/[0.1] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 shadow-lg">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#EF4444]">
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                info
              </span>
            </span>
            <p className="font-body-md text-[13px] sm:text-sm font-medium text-white/90 leading-relaxed">
              {disclaimerText}
            </p>
          </div>
          <button
            type="button"
            onClick={onCtaClick}
            className="shrink-0 font-label-md text-xs uppercase tracking-wider text-white hover:text-[#EF4444] transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <ScrollDrivenFacilitiesDeck
      items={items}
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      disclaimerText={disclaimerText}
      ctaLabel={ctaLabel}
      onCtaClick={onCtaClick}
      shouldReduceMotion={shouldReduceMotion}
    />
  );
};
