import { GalleryCategory } from './platform';

export type WebsiteSectionKey =
  | 'hero'
  | 'about'
  | 'facilities'
  | 'training'
  | 'trainers'
  | 'classes'
  | 'membership'
  | 'benefits'
  | 'offers'
  | 'testimonials'
  | 'gallery'
  | 'enquiryBanner'
  | 'faq'
  | 'contact'
  | 'location'
  | 'hours'
  | 'finalCta';

export const WEBSITE_SECTION_META: Array<{
  key: WebsiteSectionKey;
  label: string;
  anchorId: string;
  description: string;
}> = [
  { key: 'hero', label: 'Hero Banner', anchorId: 'hero', description: 'Top headline, hero photo, CTAs, and 3 key standards.' },
  { key: 'about', label: 'About Section', anchorId: 'about', description: 'Gym story introduction, featured photo, callout, and 3 pillars.' },
  { key: 'facilities', label: 'Facilities & Equipment', anchorId: 'facilities', description: 'Facility cards, imagery, and tour callout banner.' },
  { key: 'training', label: 'Training Programs', anchorId: 'training', description: 'Homepage training programs showcase and service highlights.' },
  { key: 'trainers', label: 'Coaching Staff', anchorId: 'trainers', description: 'Coaches and fitness staff roster showcase.' },
  { key: 'classes', label: 'Group Fitness Classes', anchorId: 'classes', description: 'Featured group studio classes and front-desk batch notice.' },
  { key: 'membership', label: 'Membership Plans', anchorId: 'membership', description: 'Section headings and desk notice above live membership plans.' },
  { key: 'benefits', label: 'Member Privileges', anchorId: 'benefits', description: 'Included membership benefits and 1-on-1 training note.' },
  { key: 'offers', label: 'Seasonal Offers', anchorId: 'offers', description: 'Promotional packages and limited-time offer cards.' },
  { key: 'testimonials', label: 'Testimonials', anchorId: 'testimonials', description: 'Member reviews showcase (hidden live until published reviews exist).' },
  { key: 'gallery', label: 'Gym Gallery', anchorId: 'gallery', description: 'On-site facility gallery photos and videos.' },
  { key: 'enquiryBanner', label: 'Front Desk Callout', anchorId: 'membership-enquiry', description: 'Quick Call & WhatsApp front desk registration callout.' },
  { key: 'faq', label: 'FAQs', anchorId: 'faq', description: 'Frequently asked questions accordion items.' },
  { key: 'contact', label: 'Contact & Enquiry Form', anchorId: 'contact', description: 'Homepage contact details and live Firestore enquiry form.' },
  { key: 'location', label: 'Location & Google Maps', anchorId: 'location', description: 'Address highlight, directions CTA, and embedded Google map.' },
  { key: 'hours', label: 'Opening Hours', anchorId: 'hours', description: '7-day opening hours timetable synced with Club Settings.' },
  { key: 'finalCta', label: 'Bottom Call-To-Action', anchorId: 'final-cta', description: 'Bottom banner heading, background visual, and action buttons.' },
];

export type WebsiteVisibilityMap = Record<WebsiteSectionKey, boolean>;

export interface WebsiteStandardCard {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface WebsitePillarCard {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface WebsiteFacilityCard {
  id: string;
  title: string;
  description: string;
  tag: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
}

export interface WebsiteHighlightCard {
  id: string;
  icon: string;
  title: string;
  description: string;
  tag: string;
}

export interface WebsiteTrainerCard {
  id: string;
  name: string;
  specialty: string;
  roleTitle: string;
  credentials: string;
  bio: string;
  footerTag: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
}

export interface WebsiteStudioClassCard {
  id: string;
  title: string;
  badge: string;
  icon: string;
  description: string;
  footerTag: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
}

export interface WebsiteBenefitCard {
  id: string;
  icon: string;
  title: string;
  description: string;
  footerTag: string;
}

export interface WebsiteOfferCard {
  id: string;
  badge: string;
  durationBadge: string;
  title: string;
  description: string;
  priceDisplay: string;
  priceSuffix: string;
  features: string[];
  ctaLabel: string;
  ctaLink: string;
  imageUrl?: string;
  imageAlt?: string;
  storagePath?: string;
}

export interface WebsiteFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface WebsiteProgramItem {
  id: string;
  category: 'Strength' | 'Conditioning' | 'Functional & Combat' | 'Personal Coaching';
  title: string;
  summary: string;
  equipmentFocus: string;
  targetAudience: string;
  imageUrl: string;
  imageAlt: string;
  storagePath?: string;
  icon?: string;
  tag?: string;
  visible: boolean;
  featuredOnHome: boolean;
}

export interface WebsiteGalleryItem {
  id: string;
  title: string;
  description: string;
  category: Exclude<GalleryCategory, 'All'>;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  storagePath?: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  featuredWide?: boolean;
  visible: boolean;
  createdAtIso: string;
}

export interface WebsiteTestimonialItem {
  id: string;
  memberName: string;
  contextLabel: string;
  quote: string;
  rating: number;
  photoUrl?: string;
  photoStoragePath?: string;
  status: 'draft' | 'published';
  visible: boolean;
  createdAtIso: string;
}

export interface WebsiteAboutPageContent {
  eyebrow: string;
  headline: string;
  storyParagraphs: string[];
  environmentImageUrl: string;
  environmentImageAlt: string;
  environmentStoragePath?: string;
  philosophyTitle: string;
  philosophyPoints: Array<{ id: string; label: string; detail: string }>;
  facilityZonesTitle: string;
  facilityZones: Array<{ id: string; name: string; note: string }>;
  whyChooseTitle: string;
  whyChoosePillars: Array<{ id: string; indexLabel: string; title: string; description: string }>;
  equipmentZonesTitle: string;
  equipmentOverview: Array<{ id: string; zone: string; details: string }>;
}

export interface WebsiteSectionsData {
  hero: {
    eyebrow: string;
    headlineLine1: string;
    headlineLine2: string;
    headlineHighlight: string;
    subtitle: string;
    backgroundImageUrl: string;
    backgroundImageAlt: string;
    backgroundStoragePath?: string;
    primaryCtaLabel: string;
    primaryCtaLink: string;
    secondaryCtaLabel: string;
    secondaryCtaLink: string;
    standards: WebsiteStandardCard[];
  };
  about: {
    eyebrow: string;
    title: string;
    imageUrl: string;
    imageAlt: string;
    imageStoragePath?: string;
    images: Array<{
      id: string;
      imageUrl: string;
      imageAlt: string;
      storagePath?: string;
    }>;
    imageBadgeLabel: string;
    imageBadgeTitle: string;
    paragraph1: string;
    paragraph2: string;
    calloutTitle: string;
    calloutBody: string;
    pillars: WebsitePillarCard[];
  };
  facilities: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteFacilityCard[];
    disclaimerText: string;
    ctaLabel: string;
    ctaLink: string;
  };
  training: {
    eyebrow: string;
    title: string;
    subtitle: string;
    highlightsEyebrow: string;
    highlightsTitle: string;
    highlightsSubtitle: string;
    highlights: WebsiteHighlightCard[];
    philosophyEyebrow: string;
    philosophyQuote: string;
    philosophyBadge: string;
  };
  trainers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    badgeText: string;
    items: WebsiteTrainerCard[];
  };
  classes: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteStudioClassCard[];
    noticeText: string;
    ctaLabel: string;
    ctaLink: string;
  };
  membership: {
    eyebrow: string;
    title: string;
    subtitle: string;
    deskNote: string;
    deskCtaLabel: string;
    deskCtaLink: string;
  };
  benefits: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteBenefitCard[];
    ptNoteTitle: string;
    ptNoteBody: string;
  };
  offers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteOfferCard[];
  };
  testimonials: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  gallery: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  enquiryBanner: {
    eyebrow: string;
    title: string;
    subtitle: string;
    footnote: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: WebsiteFaqItem[];
  };
  contact: {
    eyebrow: string;
    titlePrefix: string;
    subtitle: string;
    formTitle: string;
    formSubtitle: string;
    submitLabel: string;
  };
  location: {
    eyebrow: string;
    title: string;
    subtitle: string;
    directionsLabel: string;
    mapEmbedUrl: string;
  };
  hours: {
    eyebrow: string;
    title: string;
    subtitle: string;
    badgeText: string;
  };
  finalCta: {
    eyebrow: string;
    title: string;
    subtitle: string;
    backgroundImageUrl: string;
    backgroundImageAlt: string;
    backgroundStoragePath?: string;
    primaryCtaLabel: string;
    primaryCtaLink: string;
    secondaryCtaLabel: string;
    secondaryCtaLink: string;
  };
}

export type GlobalThemePresetId =
  | 'obsidian-crimson'
  | 'steel-cobalt'
  | 'emerald-iron'
  | 'amber-forge'
  | 'monochrome-slate'
  | 'custom';

export type GlobalDisplayFont =
  | 'Oswald'
  | 'Barlow Condensed'
  | 'Outfit'
  | 'Plus Jakarta Sans'
  | 'Inter';

export type GlobalBodyFont = 'Plus Jakarta Sans' | 'Inter' | 'DM Sans' | 'Manrope';
export type GlobalMonoFont = 'JetBrains Mono';
export type GlobalTypeScale = 'compact' | 'standard' | 'large';
export type GlobalCardRadiusScale = 'sharp' | 'rounded' | 'soft';
export type GlobalButtonStyle = 'solid' | 'gradient' | 'outline-accent';
export type GlobalButtonRadius = 'sharp' | 'rounded' | 'pill';
export type GlobalDensity = 'compact' | 'comfortable' | 'spacious';

export interface GlobalThemeColors {
  primary: string;
  primaryHover: string;
  secondary: string;
  background: string;
  surface: string;
  elevatedSurface: string;
  border: string;
  textPrimary: string;
  textMuted: string;
}

export interface GlobalAppearanceConfig {
  presetId: GlobalThemePresetId;
  colors: GlobalThemeColors;
  typography: {
    displayFont: GlobalDisplayFont;
    bodyFont: GlobalBodyFont;
    monoFont: GlobalMonoFont;
    scale: GlobalTypeScale;
  };
  shape: {
    cardRadius: GlobalCardRadiusScale;
    buttonStyle: GlobalButtonStyle;
    buttonRadius: GlobalButtonRadius;
    buttonUppercase: boolean;
  };
  preferences: {
    density: GlobalDensity;
    reducedMotion: boolean;
    highContrastBorders: boolean;
  };
}

export interface GlobalNavItem {
  id: string;
  label: string;
  to: string;
  visible: boolean;
  sectionKey?: WebsiteSectionKey;
}

export interface GlobalBehaviourFeatures {
  onlineMembershipSignup: boolean;
  onlineEnquiryForms: boolean;
  showPricingOnPublicSite: boolean;
  showClassSchedulePublic: boolean;
  showGalleryPublic: boolean;
  showTestimonialsPublic: boolean;
  showQrEntranceFeature: boolean;
  showWhatsappCta: boolean;
}

export interface GlobalBehaviourConfig {
  navigationItems: GlobalNavItem[];
  footerShowQuickLinks: boolean;
  footerShowPrograms: boolean;
  footerShowHours: boolean;
  showJoinNowCta: boolean;
  joinNowCtaLabel: string;
  joinNowCtaTarget: string;
  showDemoPortalSwitcher: boolean;
  features: GlobalBehaviourFeatures;
  maintenanceNotice: {
    enabled: boolean;
    message: string;
  };
}

export interface GlobalBrandingConfig {
  browserTitleTemplate: string;
  metaDescription: string;
  announcementBar: {
    enabled: boolean;
    tone: 'accent' | 'neutral' | 'warning';
    message: string;
    ctaLabel: string;
    ctaLink: string;
  };
}

export interface GlobalMemberPortalConfig {
  portalTitle: string;
  welcomeEyebrow: string;
  welcomeHeadline: string;
  welcomeSubtitle: string;
  accentColor: string;
  showQrCheckInCard: boolean;
  showCrowdOccupancyWidget: boolean;
  showWorkoutLibrary: boolean;
  showClassBooking: boolean;
  showSupportHub: boolean;
}

export interface GlobalStaffPortalConfig {
  portalBadge: string;
  ownerWorkspaceTitle: string;
  staffWorkspaceTitle: string;
  accentColor: string;
  compactNavigation: boolean;
  showQuickSearch: boolean;
  showShiftClockBanner: boolean;
}

export interface GlobalPortalConfig {
  memberPortal: GlobalMemberPortalConfig;
  staffPortal: GlobalStaffPortalConfig;
}

export interface GlobalWebsiteConfig {
  schemaVersion: number;
  theme: GlobalAppearanceConfig;
  behaviour: GlobalBehaviourConfig;
  branding: GlobalBrandingConfig;
  portals: GlobalPortalConfig;
}

export interface WebsiteContentBundle {
  schemaVersion: number;
  sectionVisibility: WebsiteVisibilityMap;
  sections: WebsiteSectionsData;
  programs: WebsiteProgramItem[];
  galleryItems: WebsiteGalleryItem[];
  testimonials: WebsiteTestimonialItem[];
  aboutPage: WebsiteAboutPageContent;
  globalSettings: GlobalWebsiteConfig;
}

export interface WebsiteAdminDoc extends WebsiteContentBundle {
  docId: 'draft';
  status: 'draft' | 'published';
  hasUnpublishedChanges: boolean;
  lastUpdatedAtIso?: string;
  lastUpdatedBy: string;
  lastUpdatedByName?: string;
  lastPublishedAtIso?: string;
  lastPublishedBy?: string;
}

export interface WebsitePublicDoc extends WebsiteContentBundle {
  docId: 'live';
  status: 'published';
  lastPublishedAtIso?: string;
  lastPublishedBy: string;
  lastPublishedByName?: string;
}

export interface WebsiteConfigVersionSnapshot {
  versionId: string;
  publishedAtIso: string;
  publishedByUid: string;
  publishedByName: string;
  changeSummary: string;
  themePresetId: GlobalThemePresetId;
  primaryColor: string;
  displayFont: GlobalDisplayFont;
  snapshot: WebsiteContentBundle;
}

export interface GlobalThemePresetDefinition {
  id: Exclude<GlobalThemePresetId, 'custom'>;
  name: string;
  description: string;
  colors: GlobalThemeColors;
}

export const GLOBAL_THEME_PRESETS: GlobalThemePresetDefinition[] = [
  {
    id: 'obsidian-crimson',
    name: 'Obsidian Crimson (Default)',
    description: 'High-contrast deep obsidian surfaces with signature athletic crimson accents.',
    colors: {
      primary: '#DC2626',
      primaryHover: '#EF4444',
      secondary: '#B91C1C',
      background: '#090909',
      surface: '#171717',
      elevatedSurface: '#222222',
      border: '#303030',
      textPrimary: '#FFFFFF',
      textMuted: '#A3A3A3',
    },
  },
  {
    id: 'steel-cobalt',
    name: 'Steel Cobalt',
    description: 'Performance steel dark surfaces paired with electric cobalt blue actions.',
    colors: {
      primary: '#2563EB',
      primaryHover: '#3B82F6',
      secondary: '#1D4ED8',
      background: '#080C14',
      surface: '#111827',
      elevatedSurface: '#1F2937',
      border: '#2B3648',
      textPrimary: '#F8FAFC',
      textMuted: '#94A3B8',
    },
  },
  {
    id: 'emerald-iron',
    name: 'Emerald Iron',
    description: 'Matte carbon charcoal with sharp athletic emerald performance highlights.',
    colors: {
      primary: '#059669',
      primaryHover: '#10B981',
      secondary: '#047857',
      background: '#070B09',
      surface: '#111916',
      elevatedSurface: '#1B2722',
      border: '#273831',
      textPrimary: '#F9FAFB',
      textMuted: '#9CA3AF',
    },
  },
  {
    id: 'amber-forge',
    name: 'Amber Forge',
    description: 'Warm industrial iron dark surfaces with forged gold-amber highlights.',
    colors: {
      primary: '#D97706',
      primaryHover: '#F59E0B',
      secondary: '#B45309',
      background: '#0C0A08',
      surface: '#1A1612',
      elevatedSurface: '#26201B',
      border: '#3A3129',
      textPrimary: '#FFFBEB',
      textMuted: '#A8A29E',
    },
  },
  {
    id: 'monochrome-slate',
    name: 'Monochrome Slate',
    description: 'Ultra-clean architectural slate grayscale with crisp light contrast actions.',
    colors: {
      primary: '#E5E7EB',
      primaryHover: '#FFFFFF',
      secondary: '#9CA3AF',
      background: '#09090B',
      surface: '#18181B',
      elevatedSurface: '#27272A',
      border: '#3F3F46',
      textPrimary: '#FAFAFA',
      textMuted: '#A1A1AA',
    },
  },
];

export const DEFAULT_GLOBAL_NAV_ITEMS: GlobalNavItem[] = [
  { id: 'nav-home', label: 'Home', to: '/', visible: true },
  { id: 'nav-about', label: 'About', to: '/about', visible: true, sectionKey: 'about' },
  { id: 'nav-programs', label: 'Programs', to: '/programs', visible: true, sectionKey: 'training' },
  { id: 'nav-membership', label: 'Memberships', to: '/membership', visible: true, sectionKey: 'membership' },
  { id: 'nav-schedule', label: 'Schedule', to: '/schedule', visible: true, sectionKey: 'classes' },
  { id: 'nav-gallery', label: 'Gallery', to: '/gallery', visible: true, sectionKey: 'gallery' },
  { id: 'nav-contact', label: 'Contact', to: '/contact', visible: true, sectionKey: 'contact' },
];

export const DEFAULT_GLOBAL_SETTINGS: GlobalWebsiteConfig = {
  schemaVersion: 2,
  theme: {
    presetId: 'obsidian-crimson',
    colors: { ...GLOBAL_THEME_PRESETS[0].colors },
    typography: {
      displayFont: 'Oswald',
      bodyFont: 'Plus Jakarta Sans',
      monoFont: 'JetBrains Mono',
      scale: 'standard',
    },
    shape: {
      cardRadius: 'rounded',
      buttonStyle: 'solid',
      buttonRadius: 'rounded',
      buttonUppercase: true,
    },
    preferences: {
      density: 'comfortable',
      reducedMotion: false,
      highContrastBorders: false,
    },
  },
  behaviour: {
    navigationItems: DEFAULT_GLOBAL_NAV_ITEMS.map((item) => ({ ...item })),
    footerShowQuickLinks: true,
    footerShowPrograms: true,
    footerShowHours: true,
    showJoinNowCta: true,
    joinNowCtaLabel: 'Join Now',
    joinNowCtaTarget: '/signup',
    showDemoPortalSwitcher: true,
    features: {
      onlineMembershipSignup: true,
      onlineEnquiryForms: true,
      showPricingOnPublicSite: true,
      showClassSchedulePublic: true,
      showGalleryPublic: true,
      showTestimonialsPublic: true,
      showQrEntranceFeature: true,
      showWhatsappCta: true,
    },
    maintenanceNotice: {
      enabled: false,
      message: '',
    },
  },
  branding: {
    browserTitleTemplate: '{gymName} — {tagline}',
    metaDescription: 'GYM REVOLUTION — Strength, conditioning, and fitness training club in Ahmedabad, India.',
    announcementBar: {
      enabled: false,
      tone: 'accent',
      message: '',
      ctaLabel: 'View Plans',
      ctaLink: '/membership',
    },
  },
  portals: {
    memberPortal: {
      portalTitle: 'Member Portal',
      welcomeEyebrow: 'ATHLETE WORKSPACE',
      welcomeHeadline: 'STAY CONSISTENT. TRAIN WITH PURPOSE.',
      welcomeSubtitle: 'Track attendance, manage membership renewals, follow your coach workouts, and book studio batches.',
      accentColor: '',
      showQrCheckInCard: true,
      showCrowdOccupancyWidget: true,
      showWorkoutLibrary: true,
      showClassBooking: true,
      showSupportHub: true,
    },
    staffPortal: {
      portalBadge: 'GYM OPERATIONS',
      ownerWorkspaceTitle: 'Owner Command Console',
      staffWorkspaceTitle: 'Staff Operations Portal',
      accentColor: '',
      compactNavigation: false,
      showQuickSearch: true,
      showShiftClockBanner: true,
    },
  },
};

export const DEVELOPER_MANAGED_CONFIG_AREAS: Array<{
  area: string;
  location: string;
  whyDeveloperOnly: string;
}> = [
  {
    area: 'Firebase Project, Database ID & Client Config',
    location: 'firebase-applet-config.json & src/lib/firebase.ts',
    whyDeveloperOnly: 'Infrastructure binding deployed with build artifacts; cannot be safely altered from browser runtime.',
  },
  {
    area: 'Server Environment Variables & Secrets',
    location: 'Server environment & server.ts (/api/* routes)',
    whyDeveloperOnly: 'Contains private API secrets and token verification keys isolated on Node.js server.',
  },
  {
    area: 'Firestore Security Rules & Indexes',
    location: 'firestore.rules & firebase-blueprint.json',
    whyDeveloperOnly: 'Server-enforced database RBAC rules requiring Firebase CLI/RPC deployment.',
  },
  {
    area: 'Core Routing Paths & Build Pipeline',
    location: 'src/App.tsx, package.json, vite.config.ts',
    whyDeveloperOnly: 'Code-level SPA routes, TypeScript compilation, and production asset bundling.',
  },
];

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_COLOR_PATTERN.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

export function sanitizeOptionalHexColor(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed.toUpperCase() : '';
}

export function sanitizeSafeNavTarget(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed.slice(0, 140);
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 260);
  }
  return fallback;
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  if (!HEX_COLOR_PATTERN.test(hexA) || !HEX_COLOR_PATTERN.test(hexB)) {
    return 21;
  }
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

const VALID_DISPLAY_FONTS: GlobalDisplayFont[] = [
  'Oswald',
  'Barlow Condensed',
  'Outfit',
  'Plus Jakarta Sans',
  'Inter',
];
const VALID_BODY_FONTS: GlobalBodyFont[] = ['Plus Jakarta Sans', 'Inter', 'DM Sans', 'Manrope'];
const VALID_SCALES: GlobalTypeScale[] = ['compact', 'standard', 'large'];
const VALID_CARD_RADII: GlobalCardRadiusScale[] = ['sharp', 'rounded', 'soft'];
const VALID_BUTTON_STYLES: GlobalButtonStyle[] = ['solid', 'gradient', 'outline-accent'];
const VALID_BUTTON_RADII: GlobalButtonRadius[] = ['sharp', 'rounded', 'pill'];
const VALID_DENSITIES: GlobalDensity[] = ['compact', 'comfortable', 'spacious'];
const VALID_PRESETS: GlobalThemePresetId[] = [
  'obsidian-crimson',
  'steel-cobalt',
  'emerald-iron',
  'amber-forge',
  'monochrome-slate',
  'custom',
];

export function normalizeGlobalSettings(raw?: Partial<GlobalWebsiteConfig> | null): GlobalWebsiteConfig {
  const def = DEFAULT_GLOBAL_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return JSON.parse(JSON.stringify(def)) as GlobalWebsiteConfig;
  }

  const rawTheme = raw.theme && typeof raw.theme === 'object' ? raw.theme : ({} as Partial<GlobalAppearanceConfig>);
  const rawColors =
    rawTheme.colors && typeof rawTheme.colors === 'object'
      ? rawTheme.colors
      : ({} as Partial<GlobalThemeColors>);
  const rawTypo =
    rawTheme.typography && typeof rawTheme.typography === 'object'
      ? rawTheme.typography
      : ({} as Partial<GlobalAppearanceConfig['typography']>);
  const rawShape =
    rawTheme.shape && typeof rawTheme.shape === 'object'
      ? rawTheme.shape
      : ({} as Partial<GlobalAppearanceConfig['shape']>);
  const rawPrefs =
    rawTheme.preferences && typeof rawTheme.preferences === 'object'
      ? rawTheme.preferences
      : ({} as Partial<GlobalAppearanceConfig['preferences']>);

  const rawBehaviour =
    raw.behaviour && typeof raw.behaviour === 'object' ? raw.behaviour : ({} as Partial<GlobalBehaviourConfig>);
  const rawFeatures =
    rawBehaviour.features && typeof rawBehaviour.features === 'object'
      ? rawBehaviour.features
      : ({} as Partial<GlobalBehaviourFeatures>);
  const rawMaint =
    rawBehaviour.maintenanceNotice && typeof rawBehaviour.maintenanceNotice === 'object'
      ? rawBehaviour.maintenanceNotice
      : ({} as Partial<GlobalBehaviourConfig['maintenanceNotice']>);

  const rawBranding =
    raw.branding && typeof raw.branding === 'object' ? raw.branding : ({} as Partial<GlobalBrandingConfig>);
  const rawAnnounce =
    rawBranding.announcementBar && typeof rawBranding.announcementBar === 'object'
      ? rawBranding.announcementBar
      : ({} as Partial<GlobalBrandingConfig['announcementBar']>);

  const rawPortals =
    raw.portals && typeof raw.portals === 'object' ? raw.portals : ({} as Partial<GlobalPortalConfig>);
  const rawMemberPortal =
    rawPortals.memberPortal && typeof rawPortals.memberPortal === 'object'
      ? rawPortals.memberPortal
      : ({} as Partial<GlobalMemberPortalConfig>);
  const rawStaffPortal =
    rawPortals.staffPortal && typeof rawPortals.staffPortal === 'object'
      ? rawPortals.staffPortal
      : ({} as Partial<GlobalStaffPortalConfig>);

  const normalizedNav: GlobalNavItem[] =
    Array.isArray(rawBehaviour.navigationItems) && rawBehaviour.navigationItems.length > 0
      ? rawBehaviour.navigationItems.slice(0, 10).map((item, idx) => ({
          id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `nav-${idx + 1}`,
          label:
            typeof item?.label === 'string' && item.label.trim()
              ? item.label.trim().slice(0, 32)
              : `Link ${idx + 1}`,
          to: sanitizeSafeNavTarget(item?.to, '/'),
          visible: typeof item?.visible === 'boolean' ? item.visible : true,
          ...(item?.sectionKey ? { sectionKey: item.sectionKey } : {}),
        }))
      : DEFAULT_GLOBAL_NAV_ITEMS.map((item) => ({ ...item }));

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : def.schemaVersion,
    theme: {
      presetId: VALID_PRESETS.includes(rawTheme.presetId as GlobalThemePresetId)
        ? (rawTheme.presetId as GlobalThemePresetId)
        : def.theme.presetId,
      colors: {
        primary: sanitizeHexColor(rawColors.primary, def.theme.colors.primary),
        primaryHover: sanitizeHexColor(rawColors.primaryHover, def.theme.colors.primaryHover),
        secondary: sanitizeHexColor(rawColors.secondary, def.theme.colors.secondary),
        background: sanitizeHexColor(rawColors.background, def.theme.colors.background),
        surface: sanitizeHexColor(rawColors.surface, def.theme.colors.surface),
        elevatedSurface: sanitizeHexColor(rawColors.elevatedSurface, def.theme.colors.elevatedSurface),
        border: sanitizeHexColor(rawColors.border, def.theme.colors.border),
        textPrimary: sanitizeHexColor(rawColors.textPrimary, def.theme.colors.textPrimary),
        textMuted: sanitizeHexColor(rawColors.textMuted, def.theme.colors.textMuted),
      },
      typography: {
        displayFont: VALID_DISPLAY_FONTS.includes(rawTypo.displayFont as GlobalDisplayFont)
          ? (rawTypo.displayFont as GlobalDisplayFont)
          : def.theme.typography.displayFont,
        bodyFont: VALID_BODY_FONTS.includes(rawTypo.bodyFont as GlobalBodyFont)
          ? (rawTypo.bodyFont as GlobalBodyFont)
          : def.theme.typography.bodyFont,
        monoFont: 'JetBrains Mono',
        scale: VALID_SCALES.includes(rawTypo.scale as GlobalTypeScale)
          ? (rawTypo.scale as GlobalTypeScale)
          : def.theme.typography.scale,
      },
      shape: {
        cardRadius: VALID_CARD_RADII.includes(rawShape.cardRadius as GlobalCardRadiusScale)
          ? (rawShape.cardRadius as GlobalCardRadiusScale)
          : def.theme.shape.cardRadius,
        buttonStyle: VALID_BUTTON_STYLES.includes(rawShape.buttonStyle as GlobalButtonStyle)
          ? (rawShape.buttonStyle as GlobalButtonStyle)
          : def.theme.shape.buttonStyle,
        buttonRadius: VALID_BUTTON_RADII.includes(rawShape.buttonRadius as GlobalButtonRadius)
          ? (rawShape.buttonRadius as GlobalButtonRadius)
          : def.theme.shape.buttonRadius,
        buttonUppercase:
          typeof rawShape.buttonUppercase === 'boolean'
            ? rawShape.buttonUppercase
            : def.theme.shape.buttonUppercase,
      },
      preferences: {
        density: VALID_DENSITIES.includes(rawPrefs.density as GlobalDensity)
          ? (rawPrefs.density as GlobalDensity)
          : def.theme.preferences.density,
        reducedMotion:
          typeof rawPrefs.reducedMotion === 'boolean'
            ? rawPrefs.reducedMotion
            : def.theme.preferences.reducedMotion,
        highContrastBorders:
          typeof rawPrefs.highContrastBorders === 'boolean'
            ? rawPrefs.highContrastBorders
            : def.theme.preferences.highContrastBorders,
      },
    },
    behaviour: {
      navigationItems: normalizedNav,
      footerShowQuickLinks:
        typeof rawBehaviour.footerShowQuickLinks === 'boolean'
          ? rawBehaviour.footerShowQuickLinks
          : def.behaviour.footerShowQuickLinks,
      footerShowPrograms:
        typeof rawBehaviour.footerShowPrograms === 'boolean'
          ? rawBehaviour.footerShowPrograms
          : def.behaviour.footerShowPrograms,
      footerShowHours:
        typeof rawBehaviour.footerShowHours === 'boolean'
          ? rawBehaviour.footerShowHours
          : def.behaviour.footerShowHours,
      showJoinNowCta:
        typeof rawBehaviour.showJoinNowCta === 'boolean'
          ? rawBehaviour.showJoinNowCta
          : def.behaviour.showJoinNowCta,
      joinNowCtaLabel:
        typeof rawBehaviour.joinNowCtaLabel === 'string' && rawBehaviour.joinNowCtaLabel.trim()
          ? rawBehaviour.joinNowCtaLabel.trim().slice(0, 32)
          : def.behaviour.joinNowCtaLabel,
      joinNowCtaTarget: sanitizeSafeNavTarget(
        rawBehaviour.joinNowCtaTarget,
        def.behaviour.joinNowCtaTarget
      ),
      showDemoPortalSwitcher:
        typeof rawBehaviour.showDemoPortalSwitcher === 'boolean'
          ? rawBehaviour.showDemoPortalSwitcher
          : def.behaviour.showDemoPortalSwitcher,
      features: {
        onlineMembershipSignup:
          typeof rawFeatures.onlineMembershipSignup === 'boolean'
            ? rawFeatures.onlineMembershipSignup
            : def.behaviour.features.onlineMembershipSignup,
        onlineEnquiryForms:
          typeof rawFeatures.onlineEnquiryForms === 'boolean'
            ? rawFeatures.onlineEnquiryForms
            : def.behaviour.features.onlineEnquiryForms,
        showPricingOnPublicSite:
          typeof rawFeatures.showPricingOnPublicSite === 'boolean'
            ? rawFeatures.showPricingOnPublicSite
            : def.behaviour.features.showPricingOnPublicSite,
        showClassSchedulePublic:
          typeof rawFeatures.showClassSchedulePublic === 'boolean'
            ? rawFeatures.showClassSchedulePublic
            : def.behaviour.features.showClassSchedulePublic,
        showGalleryPublic:
          typeof rawFeatures.showGalleryPublic === 'boolean'
            ? rawFeatures.showGalleryPublic
            : def.behaviour.features.showGalleryPublic,
        showTestimonialsPublic:
          typeof rawFeatures.showTestimonialsPublic === 'boolean'
            ? rawFeatures.showTestimonialsPublic
            : def.behaviour.features.showTestimonialsPublic,
        showQrEntranceFeature:
          typeof rawFeatures.showQrEntranceFeature === 'boolean'
            ? rawFeatures.showQrEntranceFeature
            : def.behaviour.features.showQrEntranceFeature,
        showWhatsappCta:
          typeof rawFeatures.showWhatsappCta === 'boolean'
            ? rawFeatures.showWhatsappCta
            : def.behaviour.features.showWhatsappCta,
      },
      maintenanceNotice: {
        enabled:
          typeof rawMaint.enabled === 'boolean'
            ? rawMaint.enabled
            : def.behaviour.maintenanceNotice.enabled,
        message:
          typeof rawMaint.message === 'string'
            ? rawMaint.message.trim().slice(0, 220)
            : def.behaviour.maintenanceNotice.message,
      },
    },
    branding: {
      browserTitleTemplate:
        typeof rawBranding.browserTitleTemplate === 'string' && rawBranding.browserTitleTemplate.trim()
          ? rawBranding.browserTitleTemplate.trim().slice(0, 120)
          : def.branding.browserTitleTemplate,
      metaDescription:
        typeof rawBranding.metaDescription === 'string' && rawBranding.metaDescription.trim()
          ? rawBranding.metaDescription.trim().slice(0, 260)
          : def.branding.metaDescription,
      announcementBar: {
        enabled:
          typeof rawAnnounce.enabled === 'boolean'
            ? rawAnnounce.enabled
            : def.branding.announcementBar.enabled,
        tone:
          rawAnnounce.tone === 'neutral' || rawAnnounce.tone === 'warning'
            ? rawAnnounce.tone
            : 'accent',
        message:
          typeof rawAnnounce.message === 'string'
            ? rawAnnounce.message.trim().slice(0, 180)
            : def.branding.announcementBar.message,
        ctaLabel:
          typeof rawAnnounce.ctaLabel === 'string'
            ? rawAnnounce.ctaLabel.trim().slice(0, 32)
            : def.branding.announcementBar.ctaLabel,
        ctaLink: sanitizeSafeNavTarget(
          rawAnnounce.ctaLink,
          def.branding.announcementBar.ctaLink
        ),
      },
    },
    portals: {
      memberPortal: {
        portalTitle:
          typeof rawMemberPortal.portalTitle === 'string' && rawMemberPortal.portalTitle.trim()
            ? rawMemberPortal.portalTitle.trim().slice(0, 48)
            : def.portals.memberPortal.portalTitle,
        welcomeEyebrow:
          typeof rawMemberPortal.welcomeEyebrow === 'string' && rawMemberPortal.welcomeEyebrow.trim()
            ? rawMemberPortal.welcomeEyebrow.trim().slice(0, 48)
            : def.portals.memberPortal.welcomeEyebrow,
        welcomeHeadline:
          typeof rawMemberPortal.welcomeHeadline === 'string' && rawMemberPortal.welcomeHeadline.trim()
            ? rawMemberPortal.welcomeHeadline.trim().slice(0, 100)
            : def.portals.memberPortal.welcomeHeadline,
        welcomeSubtitle:
          typeof rawMemberPortal.welcomeSubtitle === 'string'
            ? rawMemberPortal.welcomeSubtitle.trim().slice(0, 220)
            : def.portals.memberPortal.welcomeSubtitle,
        accentColor: sanitizeOptionalHexColor(rawMemberPortal.accentColor),
        showQrCheckInCard:
          typeof rawMemberPortal.showQrCheckInCard === 'boolean'
            ? rawMemberPortal.showQrCheckInCard
            : def.portals.memberPortal.showQrCheckInCard,
        showCrowdOccupancyWidget:
          typeof rawMemberPortal.showCrowdOccupancyWidget === 'boolean'
            ? rawMemberPortal.showCrowdOccupancyWidget
            : def.portals.memberPortal.showCrowdOccupancyWidget,
        showWorkoutLibrary:
          typeof rawMemberPortal.showWorkoutLibrary === 'boolean'
            ? rawMemberPortal.showWorkoutLibrary
            : def.portals.memberPortal.showWorkoutLibrary,
        showClassBooking:
          typeof rawMemberPortal.showClassBooking === 'boolean'
            ? rawMemberPortal.showClassBooking
            : def.portals.memberPortal.showClassBooking,
        showSupportHub:
          typeof rawMemberPortal.showSupportHub === 'boolean'
            ? rawMemberPortal.showSupportHub
            : def.portals.memberPortal.showSupportHub,
      },
      staffPortal: {
        portalBadge:
          typeof rawStaffPortal.portalBadge === 'string' && rawStaffPortal.portalBadge.trim()
            ? rawStaffPortal.portalBadge.trim().slice(0, 40)
            : def.portals.staffPortal.portalBadge,
        ownerWorkspaceTitle:
          typeof rawStaffPortal.ownerWorkspaceTitle === 'string' && rawStaffPortal.ownerWorkspaceTitle.trim()
            ? rawStaffPortal.ownerWorkspaceTitle.trim().slice(0, 60)
            : def.portals.staffPortal.ownerWorkspaceTitle,
        staffWorkspaceTitle:
          typeof rawStaffPortal.staffWorkspaceTitle === 'string' && rawStaffPortal.staffWorkspaceTitle.trim()
            ? rawStaffPortal.staffWorkspaceTitle.trim().slice(0, 60)
            : def.portals.staffPortal.staffWorkspaceTitle,
        accentColor: sanitizeOptionalHexColor(rawStaffPortal.accentColor),
        compactNavigation:
          typeof rawStaffPortal.compactNavigation === 'boolean'
            ? rawStaffPortal.compactNavigation
            : def.portals.staffPortal.compactNavigation,
        showQuickSearch:
          typeof rawStaffPortal.showQuickSearch === 'boolean'
            ? rawStaffPortal.showQuickSearch
            : def.portals.staffPortal.showQuickSearch,
        showShiftClockBanner:
          typeof rawStaffPortal.showShiftClockBanner === 'boolean'
            ? rawStaffPortal.showShiftClockBanner
            : def.portals.staffPortal.showShiftClockBanner,
      },
    },
  };
}

export const DEFAULT_WEBSITE_VISIBILITY: WebsiteVisibilityMap = {
  hero: true,
  about: true,
  facilities: true,
  training: true,
  trainers: true,
  classes: true,
  membership: true,
  benefits: true,
  offers: true,
  testimonials: true,
  gallery: true,
  enquiryBanner: true,
  faq: true,
  contact: true,
  location: true,
  hours: true,
  finalCta: true,
};

export const DEFAULT_WEBSITE_CONTENT: WebsiteContentBundle = {
  schemaVersion: 2,
  sectionVisibility: { ...DEFAULT_WEBSITE_VISIBILITY },
  globalSettings: JSON.parse(JSON.stringify(DEFAULT_GLOBAL_SETTINGS)) as GlobalWebsiteConfig,
  sections: {
    hero: {
      eyebrow: 'THE BIGGEST GYM IN NEW SHAHIBAUG',
      headlineLine1: 'TRANSFORM',
      headlineLine2: 'YOUR',
      headlineHighlight: 'LIMITS',
      subtitle:
        'Welcome to GYM REVOLUTION. A dedicated fitness space equipped for strength training, cardio, and everyday workout goals.',
      backgroundImageUrl:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDICmgGuBEMvd93xdxapzlSAOVCOT8BUu-5hogrLXIc8kx__Rx_sbn-rL0l7Jgt526cKAwkZMadZlGTDf7yEj1YsjLqWIxIFn_d5qHq-tagFDOA6QNS7aFN4MHZXgCbe1_ckweCuOrDcnR0l6icC9mLuSm7Fj1wbMc1Cn6DTppHYO5A8IdzCTTM0V_bjb6xk4iKwpKzOUiSjL9tTtigDowHkYOMDQCdDTcB3Z_B-geB',
      backgroundImageAlt: 'Gym Revolution elite training environment featuring heavy racks and dark architectural lighting',
      primaryCtaLabel: 'Join Now',
      primaryCtaLink: '/signup',
      secondaryCtaLabel: 'Explore Gym',
      secondaryCtaLink: '#facilities',
      standards: [
        {
          id: 'std-1',
          icon: 'fitness_center',
          title: 'STRENGTH',
          description: 'Barbells, dumbbells, benches, and workout racks',
        },
        {
          id: 'std-2',
          icon: 'directions_run',
          title: 'CARDIO',
          description: 'Equipment for endurance and everyday fitness',
        },
        {
          id: 'std-3',
          icon: 'groups',
          title: 'COMMUNITY',
          description: 'A welcoming space for all fitness levels',
        },
      ],
    },
    about: {
      eyebrow: 'WHO WE ARE',
      title: 'MORE THAN JUST A GYM',
      imageUrl: '/src/assets/images/regenerated_image_1796311908036.png',
      imageAlt: 'Focused athletic man training in GYM REVOLUTION',
      imageStoragePath: '',
      images: [
        {
          id: 'abt_img_1',
          imageUrl: '/src/assets/images/regenerated_image_1796311908036.png',
          imageAlt: 'Focused athletic man training in GYM REVOLUTION',
        },
        {
          id: 'abt_img_2',
          imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (2).jpeg',
          imageAlt: 'Strength athlete holding heavy dumbbells at GYM REVOLUTION',
        },
        {
          id: 'abt_img_3',
          imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM (1).jpeg',
          imageAlt: 'Be Strong and Train Hard at GYM REVOLUTION Nana Chiloda Ahmedabad',
        },
        {
          id: 'abt_img_4',
          imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM.jpeg',
          imageAlt: 'Dedicated physique and strength workout inside GYM REVOLUTION',
        },
      ],
      imageBadgeLabel: 'CONSISTENCY & EFFORT',
      imageBadgeTitle: 'TRAIN AT YOUR OWN PACE.',
      paragraph1:
        'GYM REVOLUTION is a welcoming fitness space where members can work towards their personal health and fitness goals using our available gym facilities and training services.',
      paragraph2:
        'Whether you are focused on building strength, improving cardiovascular endurance, or maintaining an active routine, our gym provides the essential equipment and environment to support your progress.',
      calloutTitle: 'Strength starts here!',
      calloutBody: 'Be strong, be healthy — only at Gym Revolution.',
      pillars: [
        {
          id: 'abt-p1',
          icon: 'hardware',
          title: 'STRENGTH EQUIPMENT',
          description: 'Access to barbells, dumbbells, benches, and workout machines for full-body training.',
        },
        {
          id: 'abt-p2',
          icon: 'bolt',
          title: 'WELCOMING ATMOSPHERE',
          description: 'A focused, supportive environment suited for both beginners and experienced lifters.',
        },
        {
          id: 'abt-p3',
          icon: 'space_dashboard',
          title: 'TRAINING SERVICES',
          description: 'Guidance and structured workout options available to help you stay consistent.',
        },
      ],
    },
    facilities: {
      eyebrow: 'EQUIPMENT & FACILITIES',
      title: 'GYM EQUIPMENT & FACILITIES',
      subtitle:
        'Verified strength machines, free weights, cardio equipment, functional turf area, amenities, and training services at GYM REVOLUTION.',
      items: [
        {
          id: 'fac-1',
          title: 'STRENGTH MACHINES',
          description:
            'Commercial pin-loaded and plate-loaded strength machines, GR Fitness branded machines, a specialized incline chest fly machine, and a forearm machine with three variations.',
          tag: 'STRENGTH MACHINES',
          imageUrl: '/src/assets/images/facility_strength_machines.jpg',
          imageAlt: 'Strength machines zone at GYM REVOLUTION',
        },
        {
          id: 'fac-2',
          title: 'FREE WEIGHTS',
          description:
            'Dumbbells ranging from 1 kg to 45 kg, Olympic barbells, weight plates, and adjustable workout benches.',
          tag: 'FREE WEIGHTS',
          imageUrl: '/src/assets/images/facility_interior_1795614768565.jpg',
          imageAlt: 'Free weights area at GYM REVOLUTION',
        },
        {
          id: 'fac-3',
          title: 'CARDIO EQUIPMENT',
          description:
            'Commercial treadmills and elliptical cross-trainers for cardiovascular workouts.',
          tag: 'CARDIO EQUIPMENT',
          imageUrl: '/src/assets/images/facility_cardio_zone.jpg',
          imageAlt: 'Cardio equipment zone at GYM REVOLUTION',
        },
        {
          id: 'fac-4',
          title: 'FUNCTIONAL & CROSSFIT ZONE',
          description:
            'Dedicated green artificial turf area with battle ropes, a heavy tire for tire-flip exercises, medicine balls, and a yellow overhead monkey-bar / ladder rig.',
          tag: 'FUNCTIONAL & CROSSFIT',
          imageUrl: '/src/assets/images/facility_functional_turf.jpg',
          imageAlt: 'Functional and CrossFit zone at GYM REVOLUTION',
        },
        {
          id: 'fac-5',
          title: 'WELLNESS & ENVIRONMENT',
          description:
            'Steam bath / sauna facility and sanitized restrooms. Central air conditioning, ceiling-mounted AC units, rubberized gym flooring, full-wall mirrors, and an on-site water dispenser.',
          tag: 'AMENITIES & RECOVERY',
          imageUrl: '/src/assets/images/facility_wellness_sauna.jpg',
          imageAlt: 'Wellness and climate amenities at GYM REVOLUTION',
        },
        {
          id: 'fac-6',
          title: 'TRAINING & SERVICES',
          description:
            'Certified floor trainers, occasional outdoor group workout sessions, and paid one-on-one personal training with customized workout plans (offered separately from general gym access).',
          tag: 'PAID PT AVAILABLE',
          imageUrl: '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (1).jpeg',
          imageAlt: 'Personal training and floor coaching at GYM REVOLUTION',
        },
      ],
      disclaimerText:
        'One-on-one personal training and customized workout plans through personal training are paid services offered separately from general gym membership access.',
      ctaLabel: 'Schedule A Facility Tour',
      ctaLink: '#contact',
    },
    training: {
      eyebrow: 'TRAINING SERVICES',
      title: 'PURPOSE-BUILT TRAINING PROGRAMS',
      subtitle:
        'Structured workout solutions and dedicated facility access designed around your individual fitness, conditioning, and physique aspirations.',
      highlightsEyebrow: 'ADDED VALUE',
      highlightsTitle: 'FACILITY & SERVICE HIGHLIGHTS',
      highlightsSubtitle:
        'Essential amenities and daily support available across the facility to maximize member consistency and recovery.',
      highlights: [
        {
          id: 'hl-1',
          icon: 'support_agent',
          title: 'GENERAL FLOOR GUIDANCE',
          description:
            'Everyday on-floor staff presence to assist with exercise execution, machine adjustments, and proper lifting form.',
          tag: 'DAILY FLOOR SUPPORT',
        },
        {
          id: 'hl-2',
          icon: 'groups',
          title: 'GROUP BATCH CLASSES',
          description:
            'Dynamic group studio batches for Zumba, aerobics, Power Yoga, and standard Yoga conducted on the dedicated studio floor.',
          tag: 'STUDIO SESSIONS',
        },
        {
          id: 'hl-3',
          icon: 'restaurant',
          title: 'DIET & NUTRITION',
          description:
            'Personalized dietary recommendations and nutritional advice designed to complement and fuel your training routine.',
          tag: 'NUTRITIONAL GUIDANCE',
        },
        {
          id: 'hl-4',
          icon: 'hot_tub',
          title: 'STEAM BATH & SAUNA',
          description:
            'On-site wellness and therapeutic steam bath facilities designed for muscle relaxation, detoxification, and post-workout recovery.',
          tag: 'RECOVERY FACILITY',
        },
      ],
      philosophyEyebrow: 'ATHLETIC PHILOSOPHY',
      philosophyQuote: 'FLEX YOUR EFFORT, NOT JUST YOUR MUSCLES.',
      philosophyBadge: 'GYM REVOLUTION ETHOS',
    },
    trainers: {
      eyebrow: 'COACHING STAFF',
      title: 'CERTIFIED FITNESS STAFF',
      subtitle:
        'Dedicated gym staff available for personal guidance, technique instruction, and motivation.',
      badgeText: 'EXPERIENCED FLOOR COACHES',
      items: [
        {
          id: 'trn-1',
          name: 'Lead Strength Coach',
          specialty: 'STRENGTH & CONDITIONING',
          roleTitle: 'Senior Strength Instructor',
          credentials: 'Certified Strength & Conditioning Specialist',
          bio: 'Dedicated to barbell mastery, structural symmetry, progressive overload, and injury-free athletic performance.',
          footerTag: '1-ON-1 INSTRUCTION',
          imageUrl: '/assets/aistudio/download_066d851c.png',
          imageAlt: 'GYM REVOLUTION Strength & Conditioning Coach',
        },
        {
          id: 'trn-2',
          name: 'Recomposition Coach',
          specialty: 'FAT LOSS & HYPERTROPHY',
          roleTitle: 'Conditioning Specialist',
          credentials: 'Certified Nutrition & Metabolic Coach',
          bio: 'Guides sustainable fat loss, metabolic conditioning, and structured muscle definition programs.',
          footerTag: 'TECHNIQUE & FORM',
          imageUrl: '/assets/aistudio/download_066d851c.png',
          imageAlt: 'GYM REVOLUTION Weight Loss & Hypertrophy Specialist',
        },
        {
          id: 'trn-3',
          name: 'Mobility Specialist',
          specialty: 'FUNCTIONAL & MOBILITY',
          roleTitle: 'Functional Movement Expert',
          credentials: 'Joint Mobility & Calisthenics Specialist',
          bio: 'Focuses on joint health, dynamic flexibility, rotational power, and full-body kinetic mobility.',
          footerTag: 'PROGRAM DESIGN',
          imageUrl: '/assets/aistudio/download_066d851c.png',
          imageAlt: 'GYM REVOLUTION Functional & Mobility Coach',
        },
      ],
    },
    classes: {
      eyebrow: 'STUDIO SESSIONS',
      title: 'GROUP FITNESS CLASSES',
      subtitle:
        'Dynamic group sessions hosted in our dedicated studio floor. Group classes run in batches designed for energy, community, and active wellness.',
      items: [
        {
          id: 'cls-home-1',
          title: 'ZUMBA',
          badge: 'STUDIO FLOOR',
          icon: 'music_note',
          description:
            'High-energy dance fitness sessions set to upbeat music that make cardio fun and engaging. Held in group batches on the studio floor.',
          footerTag: 'DANCE & CARDIO',
          imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-25_at_8.17.15_AM_22a77231.jpeg',
          imageAlt: 'Zumba group class in studio at GYM REVOLUTION',
        },
        {
          id: 'cls-home-2',
          title: 'AEROBICS',
          badge: 'STUDIO FLOOR',
          icon: 'directions_run',
          description:
            'Rhythmic aerobic conditioning and step workouts aimed at boosting stamina, agility, and overall cardiovascular health in a supportive group environment.',
          footerTag: 'STAMINA & AGILITY',
          imageUrl: '/src/assets/images/class_aerobics.jpg',
          imageAlt: 'Gym aerobics studio floor',
        },
        {
          id: 'cls-home-3',
          title: 'YOGA',
          badge: 'STUDIO FLOOR',
          icon: 'self_improvement',
          description:
            'Mindful movement, flexibility, and core stability sessions focusing on mobility, breathing, and balanced physical wellness.',
          footerTag: 'FLEXIBILITY & MOBILITY',
          imageUrl: '/src/assets/images/yoga_mobility_studio_1795623788299.jpg',
          imageAlt: 'Yoga and stretching in studio',
        },
      ],
      noticeText:
        'Studio batches and enrollment schedules are updated live in our Class Schedule. Contact or visit the front desk for batch timings.',
      ctaLabel: 'View Full Class Schedule',
      ctaLink: '/schedule',
    },
    membership: {
      eyebrow: 'MEMBERSHIP TIERS & RATES',
      title: 'MEMBERSHIP PLANS',
      subtitle:
        'Flexible membership packages designed for individual fitness, couples, and training groups.',
      deskNote:
        'Quarterly and half-yearly options are available through our membership plans and front desk. Reach out for custom corporate or group enrollment.',
      deskCtaLabel: 'Enquire At Desk',
      deskCtaLink: '#contact',
    },
    benefits: {
      eyebrow: 'MEMBER PRIVILEGES',
      title: "WHAT'S INCLUDED IN YOUR MEMBERSHIP",
      subtitle: 'Core membership benefits included across general floor and studio packages.',
      items: [
        {
          id: 'ben-1',
          icon: 'exercise',
          title: 'STANDARD GYM FLOOR ACCESS',
          description:
            'Full use of pin-loaded, plate-loaded machines, Olympic barbells, dumbbells 1kg–45kg, and imported cardio units.',
          footerTag: 'UNRESTRICTED ACCESS',
        },
        {
          id: 'ben-2',
          icon: 'fitness_center',
          title: 'GENERAL FLOOR STAFF GUIDANCE',
          description:
            'Floor staff available to assist with proper form, equipment orientation, machine setups, and safe lifting routines.',
          footerTag: 'DAILY SUPERVISION',
        },
        {
          id: 'ben-3',
          icon: 'sports_gymnastics',
          title: 'GROUP STUDIO BATCHES',
          description:
            'Access to scheduled studio sessions including Zumba, Aerobics, Power Yoga, and standard Yoga on the dedicated studio floor.',
          footerTag: 'COMMUNITY BATCHES',
        },
        {
          id: 'ben-4',
          icon: 'hot_tub',
          title: 'STEAM BATH & RECOVERY',
          description:
            'Access to on-site steam bath and sauna facilities for post-workout muscle relief, tension release, and accelerated recovery.',
          footerTag: 'POST-WORKOUT CARE',
        },
      ],
      ptNoteTitle: 'Note on 1-on-1 Personal Training',
      ptNoteBody:
        'Dedicated one-to-one personal training is a separately billed coaching service tailored to bodybuilding, fat loss, and athletic goals. Contact our coaching staff or front desk for personalized consultation.',
    },
    offers: {
      eyebrow: 'PERIODIC PROMOTIONS',
      title: 'SEASONAL & LIMITED-TIME OFFERS',
      subtitle: 'Featured promotional packages available at reception and during membership onboarding.',
      items: [
        {
          id: 'off-1',
          badge: 'SEASONAL OFFER',
          durationBadge: '12 + 1 MONTH',
          title: '13-MONTH EXTENDED PLAN',
          description:
            'Receive an extra 1 month complimentary on an annual membership registration. Maximizing your continuous training commitment with zero disruption.',
          priceDisplay: '₹4,999',
          priceSuffix: 'for 13 Months',
          features: [
            'Extra 1 month complimentary athletic training',
            'All gym facilities, turf, and studio batches included',
          ],
          ctaLabel: 'Enquire Now',
          ctaLink: '#contact',
        },
        {
          id: 'off-2',
          badge: 'SEASONAL SPECIAL',
          durationBadge: '24 MONTHS',
          title: '24-MONTH TWO-YEAR COMMITMENT',
          description:
            'The ultimate long-term fitness investment for committed members. Lock in our lowest per-month rate for a full two consecutive years.',
          priceDisplay: '₹7,999',
          priceSuffix: 'for 24 Months',
          features: [
            'Guaranteed price freeze for 2 full calendar years',
            'Unrestricted floor, studio floor & recovery steam bath',
          ],
          ctaLabel: 'Enquire Now',
          ctaLink: '#contact',
        },
      ],
    },
    testimonials: {
      eyebrow: 'COMMUNITY VOICES',
      title: 'MEMBER EXPERIENCES',
      subtitle: 'Verified stories and training feedback from GYM REVOLUTION members.',
    },
    gallery: {
      eyebrow: 'ON-SITE ENVIRONMENT',
      title: 'GYM REVOLUTION GALLERY',
      subtitle: 'Explore real photographs and training highlights from our workout zones and studio floor.',
    },
    enquiryBanner: {
      eyebrow: 'FRONT DESK & REGISTRATION',
      title: 'READY TO START YOUR FITNESS JOURNEY?',
      subtitle:
        'Get in touch directly with our front desk for confirmed rates, batch timings, quarterly & half-yearly options, or an on-site gym walkthrough.',
      footnote:
        'Reach out via Call or WhatsApp to get the latest pricing, trial visits, and ongoing seasonal offers.',
    },
    faq: {
      eyebrow: 'FREQUENTLY ASKED QUESTIONS',
      title: 'CLEAR ANSWERS FOR YOUR FITNESS JOURNEY',
      subtitle:
        'Find key information regarding our gym equipment, personal coaching options, membership terms, and facility schedules.',
      items: [
        {
          id: 'faq-1',
          question: 'What facilities and equipment are available at GYM REVOLUTION?',
          answer:
            'We offer pin-loaded and plate-loaded strength and isolation machines, Olympic barbells and dumbbells up to 45kg, commercial treadmills, cross-trainers, stationary bikes, a functional CrossFit area with turf strip, battle ropes, and tires, a dedicated group fitness studio, and an on-site steam bath.',
        },
        {
          id: 'faq-2',
          question: 'Do you provide personal training?',
          answer:
            'Yes, dedicated 1-on-1 personal coaching is available with tailored workout programming, form correction, and goal tracking. Personal training is a separately scheduled service—contact our front desk for personal coaching packages.',
        },
        {
          id: 'faq-3',
          question: 'Are group classes like Zumba, aerobics and yoga available?',
          answer:
            'Yes, we run regular group batch sessions on our dedicated studio floor covering Zumba, aerobics, standard yoga, and power yoga. Batches are open to active members.',
        },
        {
          id: 'faq-4',
          question: 'Is staff guidance included with membership?',
          answer:
            'General gym floor staff are on duty during operational hours to assist with machine setup, proper lifting form, and exercise safety at no extra cost. Dedicated 1-on-1 personal coaching is available separately.',
        },
        {
          id: 'faq-5',
          question: 'Do you provide diet and nutrition guidance?',
          answer:
            'Basic dietary recommendations and nutrition guidance are available to complement your training routine. Please consult our coaching staff or front desk for custom meal plans.',
        },
        {
          id: 'faq-6',
          question: 'What membership plans are available?',
          answer:
            'We provide monthly, annual, couple, and group packages, along with seasonal promotions. Quarterly and half-yearly options can be inquired directly at the front desk.',
        },
        {
          id: 'faq-7',
          question: 'Is steam bath access included?',
          answer:
            'Yes, access to our on-site steam bath and recovery facilities is included in general membership for post-workout rejuvenation.',
        },
        {
          id: 'faq-8',
          question: 'How can I enquire about membership?',
          answer:
            'You can reach us directly via phone or WhatsApp, submit our online enquiry form on this page, or visit our front desk at New Shahibaug.',
        },
      ],
    },
    contact: {
      eyebrow: 'GET IN TOUCH',
      titlePrefix: 'CONNECT WITH',
      subtitle:
        'Contact our front desk directly or submit your membership enquiry below for quick registration assistance.',
      formTitle: 'SUBMIT A MEMBERSHIP ENQUIRY',
      formSubtitle:
        'Fill out your training preferences and our front desk will get in touch with registration details.',
      submitLabel: 'SUBMIT ENQUIRY',
    },
    location: {
      eyebrow: 'VISIT OUR FACILITY',
      title: 'CONVENIENT ACCESS ON SP RING ROAD',
      subtitle:
        'Located conveniently on Sardar Patel Ring Road in Nana Chiloda with seamless connectivity and dedicated parking.',
      directionsLabel: 'GET DIRECTIONS',
      mapEmbedUrl:
        'https://maps.google.com/maps?q=SF-3,+Vedant+Aeon,+Sardar+Patel+Ring+Rd,+Nana+Chiloda,+Ahmedabad,+Gujarat+382330&t=&z=15&ie=UTF8&iwloc=&output=embed',
    },
    hours: {
      eyebrow: 'OPERATING HOURS',
      title: 'TRAIN ON YOUR SCHEDULE',
      subtitle:
        'Flexible daily gym hours from early morning to late night, open seven days a week to support consistent training routines.',
      badgeText: 'OPEN 7 DAYS A WEEK',
    },
    finalCta: {
      eyebrow: 'START TRAINING TODAY',
      title: 'YOUR FITNESS REVOLUTION STARTS NOW!',
      subtitle: 'STRONGER. FITTER. BETTER. ONE REP AT A TIME!',
      backgroundImageUrl: '/src/assets/images/hero_gym_floor_1795614767619.jpg',
      backgroundImageAlt: 'Gym Revolution facility background',
      primaryCtaLabel: 'ENQUIRE NOW',
      primaryCtaLink: '#contact',
      secondaryCtaLabel: 'MEMBERSHIPS',
      secondaryCtaLink: '#membership',
    },
  },
  programs: [
    {
      id: 'prog-strength',
      category: 'Strength',
      title: 'STRENGTH TRAINING',
      summary:
        'Progressive strength workouts utilizing our pin-loaded and plate-loaded isolation machines, Olympic barbells, and dumbbells.',
      equipmentFocus: 'Squat racks, Olympic barbells, calibrated plates, and benches.',
      targetAudience: 'Beginners through experienced lifters',
      imageUrl: '/src/assets/images/program_strength_1795614767588.jpg',
      imageAlt: 'Strength training with barbells and racks',
      icon: 'fitness_center',
      tag: 'MACHINES & FREE WEIGHTS',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-weight-loss',
      category: 'Conditioning',
      title: 'WEIGHT LOSS TRAINING',
      summary:
        'Active fitness training combining metabolic conditioning, cardio floor equipment, steady floor guidance, and practical diet tips.',
      equipmentFocus: 'Rowers, curved treadmills, air bikes, and conditioning floor.',
      targetAudience: 'All fitness levels with scalable pace',
      imageUrl: '/src/assets/images/program_conditioning_1795614768488.jpg',
      imageAlt: 'Weight loss and conditioning workouts',
      icon: 'local_fire_department',
      tag: 'CARDIO & NUTRITION',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-hypertrophy',
      category: 'Strength',
      title: 'MUSCLE BUILDING',
      summary:
        'Targeted resistance regimens integrating heavy free weights, specialized machines, and hypertrophy volume training.',
      equipmentFocus: 'Full free-weight section, plate-loaded machines, and cable stations.',
      targetAudience: 'Lifters focused on physique & lean mass',
      imageUrl: '/src/assets/images/muscle_building_floor_1795623790016.jpg',
      imageAlt: 'Muscle building gym floor and heavy weights',
      icon: 'view_in_ar',
      tag: 'HYPERTROPHY & VOLUME',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-cardio',
      category: 'Conditioning',
      title: 'CARDIO TRAINING',
      summary:
        'Cardiovascular endurance workouts utilizing commercial treadmills, cross-trainers, stationary bikes, and studio sessions.',
      equipmentFocus: 'Commercial treadmills, stair climbers, cross-trainers, and bikes.',
      targetAudience: 'Endurance builders & heart-health focused members',
      imageUrl: '/src/assets/images/facility_interior_1795614768565.jpg',
      imageAlt: 'Cardio endurance and gym interior equipment',
      icon: 'monitor_heart',
      tag: 'ENDURANCE & STUDIO',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-functional',
      category: 'Functional & Combat',
      title: 'FUNCTIONAL TRAINING',
      summary:
        'Dynamic movement routines executed on our dedicated artificial green turf strip with battle ropes, tires, and rig drills.',
      equipmentFocus: 'Artificial turf track, battle ropes, kettlebells, medicine balls, and rig.',
      targetAudience: 'Athletic conditioning & mobility development',
      imageUrl: '/src/assets/images/program_boxing_1795614768341.jpg',
      imageAlt: 'Functional training with boxing and turf drills',
      icon: 'sprint',
      tag: 'TURF & RIG DRILLS',
      visible: true,
      featuredOnHome: true,
    },
    {
      id: 'prog-pt',
      category: 'Personal Coaching',
      title: 'PERSONAL TRAINING',
      summary:
        'Dedicated 1-on-1 personalized coaching addressing specific goals like fat loss, muscular development, and form technique.',
      equipmentFocus: 'Full-facility access plus dedicated assessment and coach tracking.',
      targetAudience: 'Members seeking individualized programming',
      imageUrl: '/src/assets/images/trainer_portrait_1795614768836.jpg',
      imageAlt: 'Personal training coach guidance',
      icon: 'sports',
      tag: '1-ON-1 COACHING',
      visible: true,
      featuredOnHome: true,
    },
  ],
  galleryItems: [],
  testimonials: [],
  aboutPage: {
    eyebrow: 'About Gym Revolution',
    headline: 'Built for Focused Training and Long-Term Progression',
    storyParagraphs: [
      'GYM REVOLUTION is built in New Shahibaug to give members a disciplined, well-equipped space where consistent effort leads to measurable results.',
      'From heavy free weights and commercial cardio equipment to turf conditioning and dedicated group studio batches, every zone supports real progression at every fitness level.',
    ],
    environmentImageUrl: '/src/assets/images/facility_interior_1795614768565.jpg',
    environmentImageAlt: 'Organized free-weight and dumbbell zone inside GYM REVOLUTION',
    philosophyTitle: 'Training Philosophy',
    philosophyPoints: [
      {
        id: 'phil-1',
        label: 'Progressive Fundamentals',
        detail: 'Prioritize safe mechanics, measurable overload, and sustainable training habits.',
      },
      {
        id: 'phil-2',
        label: 'Supportive Coaching Culture',
        detail: 'Pair newcomers and experienced lifters with approachable guidance on the floor.',
      },
      {
        id: 'phil-3',
        label: 'Clean, Ready Equipment',
        detail: 'Maintain organized racks, calibrated machines, and dependable daily facility standards.',
      },
    ],
    facilityZonesTitle: 'Training Floor Breakdown',
    facilityZones: [
      {
        id: 'zone-strength',
        name: 'Free Weights & Power Racks',
        note: 'Olympic barbells, dumbbells from 1kg to 45kg+, power racks, and plate-loaded stations.',
      },
      {
        id: 'zone-cardio',
        name: 'Conditioning & Cardio Floor',
        note: 'Commercial treadmills, cross-trainers, stationary bikes, and green functional turf track.',
      },
      {
        id: 'zone-studio',
        name: 'Group Class & Recovery Area',
        note: 'Dedicated studio floor for Zumba, Aerobics, and Yoga alongside on-site steam bath facilities.',
      },
    ],
    whyChooseTitle: 'What Sets the Experience Apart',
    whyChoosePillars: [
      {
        id: 'pillar-1',
        indexLabel: '01',
        title: 'Structured Training Floor',
        description: 'Dedicated free-weight, selectorized machine, cardio, and functional turf zones built for uninterrupted workouts.',
      },
      {
        id: 'pillar-2',
        indexLabel: '02',
        title: 'Guided Coaching Support',
        description: 'On-floor fitness staff assistance for technique, machine setups, and optional 1-on-1 personal training.',
      },
      {
        id: 'pillar-3',
        indexLabel: '03',
        title: 'Goal-Aligned Programs',
        description: 'Clear strength, hypertrophy, fat loss, and studio fitness tracks tailored for beginners and experienced lifters.',
      },
      {
        id: 'pillar-4',
        indexLabel: '04',
        title: 'Connected Member Experience',
        description: 'Digital member portal with QR attendance tracking, class booking, workout plans, and transparent billing.',
      },
    ],
    equipmentZonesTitle: 'Floor & Equipment Zones',
    equipmentOverview: [
      {
        id: 'eq-1',
        zone: 'Zone 01 · Free Weights & Racks',
        details: 'Olympic barbells, heavy dumbbells, adjustable benches, squat racks, and calibrated weight plates.',
      },
      {
        id: 'eq-2',
        zone: 'Zone 02 · Selectorized & Plate-Loaded',
        details: 'Dual-pulley cable stations, leg press, chest press, lat pulldown, and targeted isolation machines.',
      },
      {
        id: 'eq-3',
        zone: 'Zone 03 · Conditioning, Turf & Recovery',
        details: 'Commercial treadmills, air bikes, sprint turf with battle ropes, and post-workout steam bath.',
      },
    ],
  },
};
