import { BusinessProfileSettings } from '../types/platform';
import {
  DEFAULT_GLOBAL_SETTINGS,
  GlobalBodyFont,
  GlobalDisplayFont,
  GlobalWebsiteConfig,
  normalizeGlobalSettings,
} from '../types/website';

export type GlobalPortalScope = 'visitor' | 'member' | 'staff';

const DISPLAY_FONT_STACKS: Record<GlobalDisplayFont, string> = {
  Oswald: '"Oswald", ui-sans-serif, system-ui, sans-serif',
  'Barlow Condensed': '"Barlow Condensed", "Oswald", ui-sans-serif, system-ui, sans-serif',
  Outfit: '"Outfit", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  'Plus Jakarta Sans': '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  Inter: '"Inter", ui-sans-serif, system-ui, sans-serif',
};

const BODY_FONT_STACKS: Record<GlobalBodyFont, string> = {
  'Plus Jakarta Sans': '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  Inter: '"Inter", ui-sans-serif, system-ui, sans-serif',
  'DM Sans': '"DM Sans", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  Manrope: '"Manrope", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(220, 38, 38, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolvePortalScope(matchedRoute: string | null): GlobalPortalScope {
  if (!matchedRoute) return 'visitor';
  if (
    matchedRoute === '/staff' ||
    matchedRoute.startsWith('/staff/') ||
    matchedRoute === '/admin' ||
    matchedRoute === '/trainer'
  ) {
    return 'staff';
  }
  if (
    matchedRoute === '/member' ||
    matchedRoute.startsWith('/member/') ||
    matchedRoute === '/attendance'
  ) {
    return 'member';
  }
  return 'visitor';
}

export function getContrastTextForAccent(accentHex: string): string {
  const clean = accentHex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? '#090909' : '#FFFFFF';
}

export function applyGlobalSettingsToDom(
  rawSettings: GlobalWebsiteConfig | undefined,
  businessProfile: BusinessProfileSettings,
  matchedRoute: string | null
): void {
  if (typeof document === 'undefined') return;

  const settings = normalizeGlobalSettings(rawSettings || DEFAULT_GLOBAL_SETTINGS);
  const root = document.documentElement;
  const scope = resolvePortalScope(matchedRoute);

  const { colors, typography, shape, preferences } = settings.theme;
  const displayStack = DISPLAY_FONT_STACKS[typography.displayFont] || DISPLAY_FONT_STACKS.Oswald;
  const bodyStack = BODY_FONT_STACKS[typography.bodyFont] || BODY_FONT_STACKS['Plus Jakarta Sans'];

  // Portal-specific accent override (inherits theme primary unless explicitly overridden by Owner)
  const portalOverrideAccent =
    scope === 'member'
      ? settings.portals.memberPortal.accentColor
      : scope === 'staff'
      ? settings.portals.staffPortal.accentColor
      : '';
  const activeAccent = portalOverrideAccent || colors.primary;
  const activeAccentHover = portalOverrideAccent || colors.primaryHover;
  const activeAccentContrast = getContrastTextForAccent(activeAccent);

  const scaleFactor =
    typography.scale === 'compact' ? '0.93' : typography.scale === 'large' ? '1.07' : '1';
  const cardRadiusPx =
    shape.cardRadius === 'sharp' ? '0.25rem' : shape.cardRadius === 'soft' ? '1.125rem' : '0.75rem';
  const buttonRadiusPx =
    shape.buttonRadius === 'sharp'
      ? '0.2rem'
      : shape.buttonRadius === 'pill'
      ? '9999px'
      : '0.5rem';

  const isCustomizedTheme =
    settings.theme.presetId !== 'obsidian-crimson' ||
    colors.primary !== DEFAULT_GLOBAL_SETTINGS.theme.colors.primary ||
    colors.background !== DEFAULT_GLOBAL_SETTINGS.theme.colors.background ||
    colors.surface !== DEFAULT_GLOBAL_SETTINGS.theme.colors.surface ||
    colors.elevatedSurface !== DEFAULT_GLOBAL_SETTINGS.theme.colors.elevatedSurface ||
    colors.border !== DEFAULT_GLOBAL_SETTINGS.theme.colors.border ||
    colors.textPrimary !== DEFAULT_GLOBAL_SETTINGS.theme.colors.textPrimary ||
    Boolean(portalOverrideAccent);

  // Core semantic CSS tokens
  root.style.setProperty('--gr-color-primary', activeAccent);
  root.style.setProperty('--gr-color-primary-hover', activeAccentHover);
  root.style.setProperty('--gr-color-primary-contrast', activeAccentContrast);
  root.style.setProperty('--gr-color-primary-soft', hexToRgba(activeAccent, 0.14));
  root.style.setProperty('--gr-color-secondary', colors.secondary);
  root.style.setProperty('--gr-color-bg', colors.background);
  root.style.setProperty('--gr-color-surface', colors.surface);
  root.style.setProperty('--gr-color-elevated', colors.elevatedSurface);
  root.style.setProperty('--gr-color-border', colors.border);
  root.style.setProperty('--gr-color-text', colors.textPrimary);
  root.style.setProperty('--gr-color-muted', colors.textMuted);
  root.style.setProperty('--gr-portal-accent', activeAccent);
  root.style.setProperty('--gr-portal-accent-hover', activeAccentHover);
  root.style.setProperty('--gr-type-scale', scaleFactor);
  root.style.setProperty('--gr-card-radius', cardRadiusPx);
  root.style.setProperty('--gr-btn-radius', buttonRadiusPx);

  // Sync Tailwind v4 @theme tokens dynamically at runtime
  root.style.setProperty('--font-display', displayStack);
  root.style.setProperty('--font-display-hero', displayStack);
  root.style.setProperty('--font-display-hero-mobile', displayStack);
  root.style.setProperty('--font-headline-xl', displayStack);
  root.style.setProperty('--font-headline-xl-mobile', displayStack);
  root.style.setProperty('--font-headline-lg', displayStack);
  root.style.setProperty('--font-headline-lg-mobile', displayStack);
  root.style.setProperty('--font-headline-md', displayStack);
  root.style.setProperty('--font-headline-sm', displayStack);
  root.style.setProperty('--font-stat-counter', displayStack);

  root.style.setProperty('--font-sans', bodyStack);
  root.style.setProperty('--font-body-xl', bodyStack);
  root.style.setProperty('--font-body-lg', bodyStack);
  root.style.setProperty('--font-body-md', bodyStack);
  root.style.setProperty('--font-body-sm', bodyStack);
  root.style.setProperty('--font-label-lg', bodyStack);
  root.style.setProperty('--font-label-md', bodyStack);
  root.style.setProperty('--font-label-sm', bodyStack);

  root.style.setProperty('--color-obsidian', colors.background);
  root.style.setProperty('--color-charcoal', colors.surface);
  root.style.setProperty('--color-athletic-red', activeAccent);
  root.style.setProperty('--color-dark-red', colors.secondary);
  root.style.setProperty('--color-soft-gray', colors.textMuted);
  root.style.setProperty('--color-border-gray', colors.border);

  root.style.setProperty('--color-gr-red', activeAccent);
  root.style.setProperty('--color-gr-red-hover', activeAccentHover);
  root.style.setProperty('--color-gr-bg', colors.background);
  root.style.setProperty('--color-gr-sidebar', colors.surface);
  root.style.setProperty('--color-gr-card', colors.surface);
  root.style.setProperty('--color-gr-elevated', colors.elevatedSurface);
  root.style.setProperty('--color-gr-border', colors.border);
  root.style.setProperty('--color-gr-text', colors.textPrimary);
  root.style.setProperty('--color-gr-muted', colors.textMuted);

  root.style.setProperty('--color-primary-container', colors.background);
  root.style.setProperty('--color-surface', colors.surface);
  root.style.setProperty('--color-surface-dim', colors.background);
  root.style.setProperty('--color-surface-container-lowest', colors.background);
  root.style.setProperty('--color-surface-container-low', colors.surface);
  root.style.setProperty('--color-surface-container', colors.surface);
  root.style.setProperty('--color-surface-container-high', colors.elevatedSurface);
  root.style.setProperty('--color-on-background', colors.textPrimary);
  root.style.setProperty('--color-on-surface', colors.textPrimary);
  root.style.setProperty('--color-on-surface-variant', colors.textMuted);
  root.style.setProperty('--color-on-tertiary-container', activeAccent);

  // Dataset flags consumed by src/index.css global utility & preference rules
  root.dataset.grThemeCustom = isCustomizedTheme ? 'true' : 'false';
  root.dataset.grRadius = shape.cardRadius;
  root.dataset.grBtnStyle = shape.buttonStyle;
  root.dataset.grBtnRadius = shape.buttonRadius;
  root.dataset.grBtnUppercase = shape.buttonUppercase ? 'true' : 'false';
  root.dataset.grDensity = preferences.density;
  root.dataset.grContrast = preferences.highContrastBorders ? 'high' : 'normal';
  root.dataset.grReducedMotion = preferences.reducedMotion ? 'true' : 'false';
  root.dataset.grTypeScale = typography.scale;
  root.dataset.grPortal = scope;

  // Dynamic browser tab title & SEO meta tags
  const gymName = businessProfile.gymName?.trim() || 'GYM REVOLUTION';
  const tagline = businessProfile.tagline?.trim() || 'Strength & Fitness Club, Ahmedabad';
  const template = settings.branding.browserTitleTemplate || '{gymName} — {tagline}';
  const resolvedTitle = template
    .replace(/\{gymName\}/gi, gymName)
    .replace(/\{tagline\}/gi, tagline);
  if (resolvedTitle && document.title !== resolvedTitle) {
    document.title = resolvedTitle;
  }

  const metaDescription = settings.branding.metaDescription?.trim();
  if (metaDescription) {
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', metaDescription);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute('content', metaDescription);
    const twDescEl = document.querySelector('meta[name="twitter:description"]');
    if (twDescEl) twDescEl.setAttribute('content', metaDescription);
  }
  const ogTitleEl = document.querySelector('meta[property="og:title"]');
  if (ogTitleEl && resolvedTitle) {
    ogTitleEl.setAttribute('content', resolvedTitle);
  }
  const twTitleEl = document.querySelector('meta[name="twitter:title"]');
  if (twTitleEl && resolvedTitle) {
    twTitleEl.setAttribute('content', resolvedTitle);
  }

  if (typeof window !== 'undefined' && window.location) {
    const canonicalHref = `${window.location.origin}${window.location.pathname || '/'}`;
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalHref);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute('content', canonicalHref);
  }

  // Dynamic favicon & social image when Owner changes logoUrl
  const logoUrl = businessProfile.logoUrl?.trim();
  if (logoUrl && (logoUrl.startsWith('/') || /^https?:\/\//i.test(logoUrl))) {
    const iconEl = document.querySelector('link[rel="icon"]');
    if (iconEl) iconEl.setAttribute('href', logoUrl);
    if (typeof window !== 'undefined' && window.location) {
      const absLogo = logoUrl.startsWith('/') ? `${window.location.origin}${logoUrl}` : logoUrl;
      const ogImgEl = document.querySelector('meta[property="og:image"]');
      if (ogImgEl) ogImgEl.setAttribute('content', absLogo);
      const twImgEl = document.querySelector('meta[name="twitter:image"]');
      if (twImgEl) twImgEl.setAttribute('content', absLogo);
    }
  }
}
