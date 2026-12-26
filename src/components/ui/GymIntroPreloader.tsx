import React, { useEffect, useRef, useState } from 'react';

interface GymIntroPreloaderProps {
  /** Active hero background photograph shown through the cutout silhouettes */
  heroImageSrc: string;
  /** Disable inside staff live editor previews */
  disabled?: boolean;
}

// Plays once per fresh page load / browser refresh on `/`, skipping internal SPA route returns.
let hasPlayedGymIntro = false;

const TOTAL_MS = 5200;
const PROGRESS_END_MS = 3850;

// Sculpted flexed bicep silhouette in 400x400 coordinate space
const BICEP_PATH =
  'M 54 286 C 120 314, 242 326, 306 298 ' +
  'C 344 282, 356 240, 340 190 ' +
  'C 324 140, 302 108, 294 88 ' +
  'C 292 66, 264 58, 242 66 ' +
  'C 218 74, 210 96, 222 114 ' +
  'C 232 128, 250 130, 262 122 ' +
  'C 274 148, 272 186, 254 214 ' +
  'C 246 150, 190 124, 144 154 ' +
  'C 126 166, 118 174, 104 168 ' +
  'C 74 156, 44 178, 40 222 ' +
  'C 38 250, 44 272, 54 286 Z';

/**
 * Silky 60fps pure-CSS landing intro preloader.
 * Uses pure vector SVG cutouts (heavy tilted dumbbell -> flexed bicep -> zoom reveal)
 * with zero raster images inside <mask> and zero mid-animation React state transitions.
 */
export const GymIntroPreloader: React.FC<GymIntroPreloaderProps> = ({
  heroImageSrc,
  disabled = false,
}) => {
  const [active, setActive] = useState<boolean>(() => {
    if (disabled || hasPlayedGymIntro) return false;
    if (typeof window !== 'undefined') {
      const reduced =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.grReducedMotion === 'true';
      if (reduced) return false;
    }
    return true;
  });

  const percentRef = useRef<HTMLSpanElement | null>(null);

  const finishIntro = () => {
    hasPlayedGymIntro = true;
    setActive(false);
  };

  useEffect(() => {
    if (disabled || !active) return;

    hasPlayedGymIntro = true;

    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    if (heroImageSrc) {
      const img = new Image();
      img.src = heroImageSrc;
    }

    // Update percentage readout directly via DOM ref (zero React re-renders during animation!)
    const start = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.max(1, Math.round((elapsed / PROGRESS_END_MS) * 100)));
      if (percentRef.current) {
        percentRef.current.textContent = `${pct}%`;
      }
      if (elapsed < PROGRESS_END_MS) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const endTimer = window.setTimeout(() => {
      finishIntro();
    }, TOTAL_MS + 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(endTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevOverflow;
    };
  }, [active, disabled, heroImageSrc]);

  if (!active || disabled) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="gr-intro-shell fixed inset-0 z-[100] overflow-hidden bg-[#090909] select-none"
    >
      {/* Layer 0: Unobstructed live hero photograph visible through the vector cutouts */}
      <img
        src={heroImageSrc}
        alt=""
        draggable={false}
        className="gr-intro-hero-img pointer-events-none absolute inset-0 h-full w-full object-cover object-center brightness-[0.82] contrast-[1.08]"
      />

      {/* Subtle directional vignette on the revealed hero photo */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 65% at 50% 50%, rgba(0,0,0,0.06) 0%, rgba(9,9,9,0.5) 100%)',
        }}
      />

      {/* Layer 1: Pure vector SVG mask curtain driven on a single 60fps CSS timeline */}
      <div className="gr-intro-curtain-wrap pointer-events-none fixed inset-0 flex items-center justify-center">
        <svg
          className="h-full w-full"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <mask
              id="gr-intro-cutout-mask"
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="1440"
              height="900"
            >
              {/* Solid white base keeps the curtain opaque everywhere */}
              <rect x="0" y="0" width="1440" height="900" fill="#ffffff" />

              {/* Cutout 1: Bold angled heavy gym dumbbell */}
              <g className="gr-intro-shape-dumbbell">
                <g transform="translate(720 450) rotate(-16) scale(1.42) translate(-200 -200)">
                  <rect x="92" y="180" width="216" height="40" rx="14" fill="#000000" />
                  <rect x="98" y="96" width="48" height="208" rx="18" fill="#000000" />
                  <rect x="254" y="96" width="48" height="208" rx="18" fill="#000000" />
                  <rect x="54" y="122" width="38" height="156" rx="15" fill="#000000" />
                  <rect x="308" y="122" width="38" height="156" rx="15" fill="#000000" />
                  <rect x="30" y="168" width="22" height="64" rx="8" fill="#000000" />
                  <rect x="348" y="168" width="22" height="64" rx="8" fill="#000000" />
                </g>
              </g>

              {/* Cutout 2: Sculpted flexed bicep muscle expanding off-screen to reveal full hero */}
              <g className="gr-intro-shape-bicep">
                <g transform="translate(720 450) scale(1.48) translate(-200 -200)">
                  <path d={BICEP_PATH} fill="#000000" />
                </g>
              </g>
            </mask>
          </defs>

          <rect
            className="gr-intro-curtain-rect"
            x="0"
            y="0"
            width="1440"
            height="900"
            mask="url(#gr-intro-cutout-mask)"
          />
        </svg>
      </div>

      {/* Ghostly opening GR emblem silhouette on obsidian (pure GPU img layer — zero mask stutter) */}
      <div className="gr-intro-ghost-logo pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
        <img
          src="/assets/gr-logo-symbol.png?v=2"
          alt=""
          draggable={false}
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 82%, 80% 82%, 80% 100%, 0 100%)' }}
          className="h-[250px] w-[250px] sm:h-[330px] sm:w-[330px] object-contain grayscale contrast-125"
        />
      </div>

      {/* Minimal progress bar & percentage readout (DOM-updated, zero React re-renders) */}
      <div className="gr-intro-hud pointer-events-none fixed bottom-7 right-7 sm:bottom-9 sm:right-10 z-20 flex items-center gap-3">
        <div className="relative h-[1.5px] w-24 sm:w-32 overflow-hidden bg-white/20">
          <div className="gr-intro-progress-bar h-full w-full bg-white" />
        </div>
        <span
          ref={percentRef}
          className="w-9 text-right font-mono text-[11px] font-medium tabular-nums tracking-wider text-white/85"
        >
          1%
        </span>
      </div>

      {/* Discreet Skip button */}
      <button
        type="button"
        onClick={finishIntro}
        className="gr-intro-hud fixed bottom-6 left-7 sm:bottom-8 sm:left-10 z-20 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
      >
        Skip
      </button>
    </div>
  );
};
