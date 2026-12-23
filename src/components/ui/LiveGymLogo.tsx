import React from 'react';

interface LiveGymLogoProps {
  className?: string;
  /** 'always' continuously presses reps; 'hover' animates on hover; 'idle' stays static */
  mode?: 'always' | 'hover' | 'idle';
  /** Press cadence */
  speed?: 'normal' | 'fast';
  /** Accessible label; empty string marks it decorative */
  alt?: string;
}

const BADGE_SRC = '/assets/gr-logo-badge.png?v=1';
const LIFTER_SRC = '/assets/gr-logo-lifter.png?v=1';

/**
 * High-resolution animated Gym Revolution GR emblem built from pixel-exact layers
 * of the original 512x512 logo artwork. Uses pure GPU-composited CSS keyframes so
 * the barbell press loops smoothly at 60fps with zero stalls or remount glitches.
 */
export const LiveGymLogo: React.FC<LiveGymLogoProps> = ({
  className = 'h-12 w-12',
  mode = 'always',
  speed = 'normal',
  alt = '',
}) => {
  const lifterAnimationClass =
    mode === 'always'
      ? speed === 'fast'
        ? 'gr-logo-lifter-fast'
        : 'gr-logo-lifter-animate'
      : mode === 'hover'
        ? 'gr-logo-lifter-on-hover'
        : '';

  return (
    <span
      className={`relative inline-block shrink-0 select-none overflow-visible ${
        mode === 'hover' ? 'gr-logo-hover' : ''
      } ${className}`}
      {...(alt ? { role: 'img' as const, 'aria-label': alt } : { 'aria-hidden': true as const })}
    >
      {/* Back layer: exact original lifter + curved barbell + red/white plates pressing reps */}
      <img
        src={LIFTER_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className={`pointer-events-none absolute inset-0 h-full w-full object-contain gr-logo-lifter ${lifterAnimationClass}`}
      />

      {/* Front layer: exact original static GR circular badge */}
      <img
        src={BADGE_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className="pointer-events-none relative z-10 h-full w-full object-contain"
      />
    </span>
  );
};
