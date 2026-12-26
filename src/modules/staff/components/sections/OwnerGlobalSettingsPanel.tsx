import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Globe,
  History,
  Layout,
  Lock,
  Megaphone,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Type,
  UploadCloud,
} from 'lucide-react';
import { useGymPolicies } from '../../../../context/GymPoliciesContext';
import { useWebsiteContent } from '../../../../context/WebsiteContentContext';
import { cloneWebsiteBundle } from '../../../../lib/websiteContentService';
import {
  DEFAULT_GLOBAL_SETTINGS,
  DEVELOPER_MANAGED_CONFIG_AREAS,
  getContrastRatio,
  GLOBAL_THEME_PRESETS,
  GlobalBodyFont,
  GlobalButtonRadius,
  GlobalButtonStyle,
  GlobalCardRadiusScale,
  GlobalDensity,
  GlobalDisplayFont,
  GlobalThemeColors,
  GlobalTypeScale,
  GlobalWebsiteConfig,
  normalizeGlobalSettings,
  sanitizeHexColor,
  WEBSITE_SECTION_META,
  WebsiteContentBundle,
} from '../../../../types/website';
import { StaffPortalSection } from '../../../../types/platform';

interface OwnerGlobalSettingsPanelProps {
  onNavigateSection: (section: StaffPortalSection) => void;
  onSetStatus: (msg: string) => void;
  onSetError: (msg: string) => void;
  onRecordSettingsAudit?: (section: 'system_preferences', summary: string) => Promise<void>;
}

type GlobalSubTab = 'appearance' | 'behaviour' | 'branding' | 'portals' | 'versions';

const DISPLAY_FONT_OPTIONS: GlobalDisplayFont[] = [
  'Oswald',
  'Barlow Condensed',
  'Outfit',
  'Plus Jakarta Sans',
  'Inter',
];

const BODY_FONT_OPTIONS: GlobalBodyFont[] = ['Plus Jakarta Sans', 'Inter', 'DM Sans', 'Manrope'];

const COLOR_FIELD_META: Array<{ key: keyof GlobalThemeColors; label: string; hint: string }> = [
  { key: 'primary', label: 'Primary Accent', hint: 'Main CTAs, active nav badges, key icons' },
  { key: 'primaryHover', label: 'Primary Hover', hint: 'Hover state for primary buttons & highlights' },
  { key: 'secondary', label: 'Secondary Accent', hint: 'Deep gradient end & supporting accents' },
  { key: 'background', label: 'Page Background', hint: 'Main obsidian canvas & portal shell backdrop' },
  { key: 'surface', label: 'Card & Sidebar Surface', hint: 'Cards, sidebars, footer & modal panels' },
  { key: 'elevatedSurface', label: 'Elevated Surface', hint: 'Hover cards, dropdowns & inset blocks' },
  { key: 'border', label: 'Divider & Border', hint: 'Card borders, table lines & input strokes' },
  { key: 'textPrimary', label: 'Primary Text', hint: 'Headlines, labels & main body copy' },
  { key: 'textMuted', label: 'Muted Text', hint: 'Subtitles, metadata & helper captions' },
];

function formatDateTime(iso?: string): string {
  if (!iso) return 'Not yet recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not yet recorded';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OwnerGlobalSettingsPanel: React.FC<OwnerGlobalSettingsPanelProps> = ({
  onNavigateSection,
  onSetStatus,
  onSetError,
  onRecordSettingsAudit,
}) => {
  const { businessProfile } = useGymPolicies();
  const {
    publishedContent,
    publishedMeta,
    draftContent,
    draftMeta,
    ownerPreviewEnabled,
    setOwnerPreviewEnabled,
    versionHistory,
    historyLoading,
    saveDraft,
    publishWebsite,
    discardDraftChanges,
    restoreVersionToDraft,
  } = useWebsiteContent();

  const [subTab, setSubTab] = useState<GlobalSubTab>('appearance');
  const [workingBundle, setWorkingBundle] = useState<WebsiteContentBundle>(() =>
    cloneWebsiteBundle(draftContent)
  );
  const [hasLocalEdits, setHasLocalEdits] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [publishSummaryInput, setPublishSummaryInput] = useState('');
  const [showPublishModal, setShowPublishModal] = useState(false);

  // Keep working bundle synced with Firestore draft when Owner has not started local unsaved edits
  useEffect(() => {
    if (!hasLocalEdits) {
      setWorkingBundle(cloneWebsiteBundle(draftContent));
    }
  }, [draftContent, hasLocalEdits]);

  const gs: GlobalWebsiteConfig = workingBundle.globalSettings || DEFAULT_GLOBAL_SETTINGS;

  const updateGlobalSettings = (updater: (prev: GlobalWebsiteConfig) => GlobalWebsiteConfig) => {
    setWorkingBundle((prev) => ({
      ...prev,
      schemaVersion: 2,
      globalSettings: updater(prev.globalSettings || DEFAULT_GLOBAL_SETTINGS),
    }));
    setHasLocalEdits(true);
  };

  const applyPreset = (presetId: (typeof GLOBAL_THEME_PRESETS)[number]['id']) => {
    const preset = GLOBAL_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateGlobalSettings((prev) => ({
      ...prev,
      theme: {
        ...prev.theme,
        presetId: preset.id,
        colors: { ...preset.colors },
      },
    }));
  };

  const updateColorToken = (key: keyof GlobalThemeColors, rawValue: string) => {
    updateGlobalSettings((prev) => ({
      ...prev,
      theme: {
        ...prev.theme,
        presetId: 'custom',
        colors: {
          ...prev.theme.colors,
          [key]: rawValue,
        },
      },
    }));
  };

  const textOnBgContrast = useMemo(
    () => getContrastRatio(gs.theme.colors.textPrimary, gs.theme.colors.background),
    [gs.theme.colors.textPrimary, gs.theme.colors.background]
  );
  const textOnSurfaceContrast = useMemo(
    () => getContrastRatio(gs.theme.colors.textPrimary, gs.theme.colors.surface),
    [gs.theme.colors.textPrimary, gs.theme.colors.surface]
  );
  const lowContrastWarning = textOnBgContrast < 4.5 || textOnSurfaceContrast < 4.5;

  const resolvedBrowserTitlePreview = useMemo(() => {
    const gymName = businessProfile.gymName?.trim() || 'GYM REVOLUTION';
    const tagline = businessProfile.tagline?.trim() || 'Strength & Fitness Club';
    return (gs.branding.browserTitleTemplate || '{gymName} — {tagline}')
      .replace(/\{gymName\}/gi, gymName)
      .replace(/\{tagline\}/gi, tagline);
  }, [businessProfile.gymName, businessProfile.tagline, gs.branding.browserTitleTemplate]);

  const handleSaveDraftClick = async () => {
    setSavingDraft(true);
    onSetError('');
    const normalizedBundle: WebsiteContentBundle = {
      ...workingBundle,
      schemaVersion: 2,
      globalSettings: normalizeGlobalSettings(gs),
    };
    const res = await saveDraft(normalizedBundle);
    setSavingDraft(false);
    if (!res.success) {
      onSetError(res.error || 'Failed to save global settings draft.');
      return;
    }
    setWorkingBundle(normalizedBundle);
    setHasLocalEdits(false);
    onSetStatus(
      'Global configuration saved to Owner Draft. Enable "Preview Draft Site-Wide" or click Publish Live to push updates.'
    );
  };

  const handlePublishLiveClick = async () => {
    setPublishing(true);
    onSetError('');
    const normalizedBundle: WebsiteContentBundle = {
      ...workingBundle,
      schemaVersion: 2,
      globalSettings: normalizeGlobalSettings(gs),
    };
    const summary =
      publishSummaryInput.trim() ||
      `Theme (${normalizedBundle.globalSettings.theme.presetId}) & global configuration update`;

    const res = await publishWebsite(normalizedBundle, summary);
    setPublishing(false);
    if (!res.success) {
      onSetError(res.error || 'Failed to publish global configuration.');
      return;
    }
    setHasLocalEdits(false);
    setShowPublishModal(false);
    setPublishSummaryInput('');
    if (onRecordSettingsAudit) {
      void onRecordSettingsAudit('system_preferences', `Published global website config: ${summary}`);
    }
    onSetStatus(
      'Global settings published live! All visitors, members, and staff terminals now synchronize automatically.'
    );
  };

  const handleDiscardChanges = async () => {
    setDiscarding(true);
    onSetError('');
    const res = await discardDraftChanges();
    setDiscarding(false);
    if (!res.success) {
      onSetError(res.error || 'Failed to discard draft changes.');
      return;
    }
    setWorkingBundle(cloneWebsiteBundle(publishedContent));
    setHasLocalEdits(false);
    onSetStatus('Reverted draft back to the live published global configuration.');
  };

  const handleResetDefaults = () => {
    updateGlobalSettings(() => JSON.parse(JSON.stringify(DEFAULT_GLOBAL_SETTINGS)) as GlobalWebsiteConfig);
    onSetStatus('Loaded default Obsidian Crimson global configuration into local editor. Save or Publish to apply.');
  };

  const handleRestoreVersion = async (versionId: string) => {
    setRestoringVersionId(versionId);
    onSetError('');
    const res = await restoreVersionToDraft(versionId);
    setRestoringVersionId(null);
    if (!res.success) {
      onSetError(res.error || 'Could not restore snapshot into draft.');
      return;
    }
    setHasLocalEdits(false);
    setOwnerPreviewEnabled(true);
    onSetStatus(
      'Version snapshot loaded into Draft with Owner Live Preview enabled. Inspect the site and click Publish Live when ready.'
    );
  };

  const moveNavItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    const list = [...gs.behaviour.navigationItems];
    if (target < 0 || target >= list.length) return;
    const [removed] = list.splice(index, 1);
    list.splice(target, 0, removed);
    updateGlobalSettings((prev) => ({
      ...prev,
      behaviour: {
        ...prev.behaviour,
        navigationItems: list,
      },
    }));
  };

  const hasPendingChanges = hasLocalEdits || draftMeta.hasUnpublishedChanges;

  return (
    <div className="space-y-5">
      {/* Control Header & Sync Status */}
      <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DC2626]/40 bg-[#DC2626]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F87171]">
                <Lock className="h-3 w-3" />
                <span>Owner-Only Global Control Center</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  hasPendingChanges
                    ? 'border-[#D97706]/50 bg-[#D97706]/10 text-[#FBBF24]'
                    : 'border-[#065F46] bg-[#062E22] text-[#34D399]'
                }`}
              >
                {hasPendingChanges ? 'Draft Has Unpublished Updates' : 'Live Synced With All Terminals'}
              </span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold uppercase text-white tracking-wide">
              Global Settings, Theme &amp; Platform Configuration
            </h3>
            <p className="text-xs text-[#A3A3A3] max-w-3xl">
              Single source of truth for theme palette, typography, navigation, public feature flags, announcements, and Member/Staff portal experience. Changes persist in Firestore and propagate live across desktop and mobile.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOwnerPreviewEnabled(!ownerPreviewEnabled)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                ownerPreviewEnabled
                  ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#FCD34D]'
                  : 'border-[#303030] bg-[#101010] text-[#B8B8B8] hover:text-white'
              }`}
              title="Preview saved draft changes across the whole website & portals in your browser without affecting visitors or staff"
            >
              {ownerPreviewEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{ownerPreviewEnabled ? 'Draft Preview: ON' : 'Preview Draft Site-Wide'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3 py-2 text-xs font-semibold uppercase text-[#B8B8B8] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Defaults</span>
            </button>

            {hasPendingChanges && (
              <button
                type="button"
                disabled={discarding}
                onClick={handleDiscardChanges}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3 py-2 text-xs font-semibold uppercase text-[#F87171] hover:border-[#DC2626] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${discarding ? 'animate-spin' : ''}`} />
                <span>Discard Draft</span>
              </button>
            )}

            <button
              type="button"
              disabled={savingDraft}
              onClick={handleSaveDraftClick}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#404040] bg-[#222222] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:border-[#DC2626] cursor-pointer disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingDraft ? 'Saving Draft...' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              disabled={publishing}
              onClick={() => setShowPublishModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>{publishing ? 'Publishing...' : 'Publish Live'}</span>
            </button>
          </div>
        </div>

        {/* Metadata bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#282828] pt-3 text-[11px] text-[#A3A3A3]">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Last Published:{' '}
              <strong className="text-white">{formatDateTime(publishedMeta.lastPublishedAtIso)}</strong>
              {publishedMeta.lastPublishedByName ? ` by ${publishedMeta.lastPublishedByName}` : ''}
            </span>
            <span>
              Draft Updated:{' '}
              <strong className="text-white">{formatDateTime(draftMeta.lastUpdatedAtIso)}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('website')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#EF4444] hover:underline cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Open Visual Website Content Editor</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[#303030] bg-[#141414] p-2">
        {[
          { id: 'appearance' as GlobalSubTab, label: 'Appearance & Theme', icon: Palette },
          { id: 'behaviour' as GlobalSubTab, label: 'Navigation & Features', icon: Sliders },
          { id: 'branding' as GlobalSubTab, label: 'Branding & Announcements', icon: Megaphone },
          { id: 'portals' as GlobalSubTab, label: 'Member & Staff Portals', icon: Layout },
          { id: 'versions' as GlobalSubTab, label: 'Versions & Scope', icon: History },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                active
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#101010] text-[#A3A3A3] border border-[#2B2B2B] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. APPEARANCE & THEME */}
      {subTab === 'appearance' && (
        <div className="space-y-5">
          {/* Presets */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#EF4444]" />
                  <span>Curated Theme Presets</span>
                </h4>
                <p className="text-xs text-[#A3A3A3]">
                  Apply a complete cohesive color system across the Visitor website, Member Portal, and Staff console, or customize individual tokens below.
                </p>
              </div>
              <span className="text-[11px] font-mono uppercase text-[#A3A3A3] border border-[#303030] rounded-md px-2.5 py-1 bg-[#101010]">
                Active: {gs.theme.presetId}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {GLOBAL_THEME_PRESETS.map((preset) => {
                const isSelected = gs.theme.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer space-y-2.5 ${
                      isSelected
                        ? 'border-[#DC2626] bg-[#101010] ring-1 ring-[#DC2626]/50'
                        : 'border-[#2E2E2E] bg-[#111111] hover:border-[#525252]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-4 w-4 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.colors.primary }}
                        />
                        <span
                          className="h-4 w-4 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.colors.background }}
                        />
                        <span
                          className="h-4 w-4 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.colors.surface }}
                        />
                      </div>
                      {isSelected && <CheckCircle2 className="h-4 w-4 text-[#34D399]" />}
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase text-white">{preset.name}</p>
                      <p className="text-[11px] text-[#A3A3A3] mt-0.5 line-clamp-2">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Token Editor + Live Preview Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2C2C] pb-3">
                <div>
                  <h4 className="font-display text-lg font-bold uppercase text-white">
                    Global Color Tokens
                  </h4>
                  <p className="text-xs text-[#A3A3A3]">
                    Hex values feed global CSS custom properties site-wide.
                  </p>
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    lowContrastWarning
                      ? 'border-[#D97706] bg-[#D97706]/10 text-[#FBBF24]'
                      : 'border-[#065F46] bg-[#062E22] text-[#34D399]'
                  }`}
                >
                  {lowContrastWarning ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Contrast {textOnBgContrast}:1 (Bg) · {textOnSurfaceContrast}:1 (Card)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {COLOR_FIELD_META.map((field) => {
                  const val = gs.theme.colors[field.key];
                  return (
                    <div
                      key={field.key}
                      className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-3 space-y-1.5"
                    >
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-white">
                        {field.label}
                      </label>
                      <p className="text-[10px] text-[#8E8E8E]">{field.hint}</p>
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="color"
                          aria-label={field.label}
                          value={sanitizeHexColor(val, '#DC2626')}
                          onChange={(e) => updateColorToken(field.key, e.target.value.toUpperCase())}
                          className="h-8 w-10 rounded border border-[#303030] bg-transparent cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={val}
                          maxLength={7}
                          onChange={(e) => updateColorToken(field.key, e.target.value.toUpperCase())}
                          className="h-8 w-full rounded border border-[#303030] bg-[#181818] px-2 font-mono text-xs text-white focus:border-[#DC2626] focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Mini Theme Preview Card */}
            <div className="lg:col-span-4 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
              <h4 className="font-display text-lg font-bold uppercase text-white">
                Instant Theme Sandbox
              </h4>
              <div
                className="rounded-xl p-4 space-y-4 transition-all border"
                style={{
                  backgroundColor: gs.theme.colors.background,
                  borderColor: gs.theme.colors.border,
                  color: gs.theme.colors.textPrimary,
                  fontFamily: gs.theme.typography.bodyFont,
                }}
              >
                <div
                  className="p-4 space-y-3 border"
                  style={{
                    backgroundColor: gs.theme.colors.surface,
                    borderColor: gs.theme.colors.border,
                    borderRadius:
                      gs.theme.shape.cardRadius === 'sharp'
                        ? '4px'
                        : gs.theme.shape.cardRadius === 'soft'
                        ? '18px'
                        : '10px',
                  }}
                >
                  <span
                    className="inline-block text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded"
                    style={{
                      backgroundColor: `${gs.theme.colors.primary}22`,
                      color: gs.theme.colors.primary,
                    }}
                  >
                    Live Preview Card
                  </span>
                  <h5
                    className="text-xl font-bold uppercase leading-tight"
                    style={{
                      fontFamily: gs.theme.typography.displayFont,
                      color: gs.theme.colors.textPrimary,
                    }}
                  >
                    Transform Your Limits
                  </h5>
                  <p className="text-xs leading-relaxed" style={{ color: gs.theme.colors.textMuted }}>
                    Sample typography ({gs.theme.typography.displayFont} + {gs.theme.typography.bodyFont}) across cards and portals.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <span
                      className="px-3.5 py-2 text-xs font-bold tracking-wider inline-block"
                      style={{
                        backgroundColor:
                          gs.theme.shape.buttonStyle === 'outline-accent'
                            ? 'transparent'
                            : gs.theme.colors.primary,
                        backgroundImage:
                          gs.theme.shape.buttonStyle === 'gradient'
                            ? `linear-gradient(135deg, ${gs.theme.colors.primary}, ${gs.theme.colors.secondary})`
                            : undefined,
                        border: `1px solid ${gs.theme.colors.primary}`,
                        color:
                          gs.theme.shape.buttonStyle === 'outline-accent'
                            ? gs.theme.colors.primary
                            : '#FFFFFF',
                        borderRadius:
                          gs.theme.shape.buttonRadius === 'sharp'
                            ? '3px'
                            : gs.theme.shape.buttonRadius === 'pill'
                            ? '999px'
                            : '8px',
                        textTransform: gs.theme.shape.buttonUppercase ? 'uppercase' : 'none',
                      }}
                    >
                      Join Membership
                    </span>
                    <span
                      className="px-3.5 py-2 text-xs font-semibold border inline-block"
                      style={{
                        backgroundColor: gs.theme.colors.elevatedSurface,
                        borderColor: gs.theme.colors.border,
                        color: gs.theme.colors.textPrimary,
                        borderRadius:
                          gs.theme.shape.buttonRadius === 'sharp'
                            ? '3px'
                            : gs.theme.shape.buttonRadius === 'pill'
                            ? '999px'
                            : '8px',
                      }}
                    >
                      Explore
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[#A3A3A3]">
                Save Draft and toggle <strong>Draft Preview: ON</strong> to inspect this theme live across every real page before publishing.
              </p>
            </div>
          </div>

          {/* Typography, Shape & Preferences */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
              <h4 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
                <Type className="h-4 w-4 text-[#EF4444]" />
                <span>Typography System</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Display Heading Font
                  </label>
                  <select
                    value={gs.theme.typography.displayFont}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          typography: {
                            ...prev.theme.typography,
                            displayFont: e.target.value as GlobalDisplayFont,
                          },
                        },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    {DISPLAY_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Body &amp; UI Font
                  </label>
                  <select
                    value={gs.theme.typography.bodyFont}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          typography: {
                            ...prev.theme.typography,
                            bodyFont: e.target.value as GlobalBodyFont,
                          },
                        },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    {BODY_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Global Font Scale
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['compact', 'standard', 'large'] as GlobalTypeScale[]).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() =>
                          updateGlobalSettings((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              typography: { ...prev.theme.typography, scale: sc },
                            },
                          }))
                        }
                        className={`h-9 rounded-lg border text-xs font-semibold uppercase cursor-pointer ${
                          gs.theme.typography.scale === sc
                            ? 'border-[#DC2626] bg-[#DC2626]/20 text-white'
                            : 'border-[#303030] bg-[#101010] text-[#A3A3A3]'
                        }`}
                      >
                        {sc}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
              <h4 className="font-display text-lg font-bold uppercase text-white">
                Buttons, Surfaces &amp; Motion
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Card Corner Radius
                  </label>
                  <select
                    value={gs.theme.shape.cardRadius}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          shape: {
                            ...prev.theme.shape,
                            cardRadius: e.target.value as GlobalCardRadiusScale,
                          },
                        },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="sharp">Sharp Athletic (4px)</option>
                    <option value="rounded">Balanced Rounded (12px)</option>
                    <option value="soft">Soft Pillowy (18px)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Button Style &amp; Fill
                  </label>
                  <select
                    value={gs.theme.shape.buttonStyle}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          shape: {
                            ...prev.theme.shape,
                            buttonStyle: e.target.value as GlobalButtonStyle,
                          },
                        },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="solid">Solid Accent Fill</option>
                    <option value="gradient">Dual-Tone Gradient</option>
                    <option value="outline-accent">Bold Accent Outline</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Button Radius
                  </label>
                  <select
                    value={gs.theme.shape.buttonRadius}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          shape: {
                            ...prev.theme.shape,
                            buttonRadius: e.target.value as GlobalButtonRadius,
                          },
                        },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="sharp">Sharp (3px)</option>
                    <option value="rounded">Rounded (8px)</option>
                    <option value="pill">Pill (Full)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Layout Density
                  </label>
                  <select
                    value={gs.theme.preferences.density}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          preferences: {
                            ...prev.theme.preferences,
                            density: e.target.value as GlobalDensity,
                          },
                        },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                  >
                    <option value="compact">Compact</option>
                    <option value="comfortable">Comfortable (Default)</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                <label className="flex items-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#101010] p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gs.theme.shape.buttonUppercase}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          shape: { ...prev.theme.shape, buttonUppercase: e.target.checked },
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                  <span className="text-white font-medium">Uppercase CTAs</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#101010] p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gs.theme.preferences.reducedMotion}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          preferences: {
                            ...prev.theme.preferences,
                            reducedMotion: e.target.checked,
                          },
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                  <span className="text-white font-medium">Reduce Motion</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#101010] p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gs.theme.preferences.highContrastBorders}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          preferences: {
                            ...prev.theme.preferences,
                            highContrastBorders: e.target.checked,
                          },
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                  <span className="text-white font-medium">High-Contrast Lines</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. NAVIGATION, FEATURE FLAGS & SECTION VISIBILITY */}
      {subTab === 'behaviour' && (
        <div className="space-y-5">
          {/* Top Navigation Bar Control */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2C2C] pb-3">
              <div>
                <h4 className="font-display text-lg font-bold uppercase text-white">
                  Website Header Navigation &amp; CTAs
                </h4>
                <p className="text-xs text-[#A3A3A3]">
                  Reorder, rename, or hide navigation links across desktop and mobile menus, and control header action buttons.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {gs.behaviour.navigationItems.map((nav, idx) => (
                <div
                  key={nav.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#101010] p-2.5 text-xs"
                >
                  <label className="inline-flex items-center gap-2 px-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nav.visible}
                      onChange={(e) => {
                        const list = [...gs.behaviour.navigationItems];
                        list[idx] = { ...list[idx], visible: e.target.checked };
                        updateGlobalSettings((prev) => ({
                          ...prev,
                          behaviour: { ...prev.behaviour, navigationItems: list },
                        }));
                      }}
                      className="h-4 w-4 accent-[#DC2626]"
                    />
                    <span className="text-[10px] font-bold uppercase text-[#A3A3A3]">Show</span>
                  </label>

                  <input
                    type="text"
                    value={nav.label}
                    maxLength={32}
                    onChange={(e) => {
                      const list = [...gs.behaviour.navigationItems];
                      list[idx] = { ...list[idx], label: e.target.value };
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        behaviour: { ...prev.behaviour, navigationItems: list },
                      }));
                    }}
                    aria-label={`Label for ${nav.id}`}
                    className="h-9 flex-1 min-w-[130px] rounded-md border border-[#303030] bg-[#181818] px-2.5 text-white font-semibold"
                  />

                  <input
                    type="text"
                    value={nav.to}
                    maxLength={140}
                    onChange={(e) => {
                      const list = [...gs.behaviour.navigationItems];
                      list[idx] = { ...list[idx], to: e.target.value };
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        behaviour: { ...prev.behaviour, navigationItems: list },
                      }));
                    }}
                    aria-label={`Route target for ${nav.id}`}
                    className="h-9 flex-1 min-w-[140px] rounded-md border border-[#303030] bg-[#181818] px-2.5 font-mono text-[#B8B8B8]"
                  />

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveNavItem(idx, -1)}
                      className="h-8 w-8 rounded border border-[#303030] bg-[#181818] inline-flex items-center justify-center text-white disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === gs.behaviour.navigationItems.length - 1}
                      onClick={() => moveNavItem(idx, 1)}
                      className="h-8 w-8 rounded border border-[#303030] bg-[#181818] inline-flex items-center justify-center text-white disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-3 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gs.behaviour.showJoinNowCta}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        behaviour: { ...prev.behaviour, showJoinNowCta: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                  <span>Show Header Join CTA Button</span>
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={gs.behaviour.joinNowCtaLabel}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      behaviour: { ...prev.behaviour, joinNowCtaLabel: e.target.value },
                    }))
                  }
                  placeholder="Join Now"
                  className="h-9 w-full rounded border border-[#303030] bg-[#181818] px-2.5 text-white"
                />
                <input
                  type="text"
                  maxLength={140}
                  value={gs.behaviour.joinNowCtaTarget}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      behaviour: { ...prev.behaviour, joinNowCtaTarget: e.target.value },
                    }))
                  }
                  placeholder="/signup"
                  className="h-9 w-full rounded border border-[#303030] bg-[#181818] px-2.5 font-mono text-[#B8B8B8]"
                />
              </div>

              <div className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-3 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  Header &amp; Footer Modules
                </p>
                {[
                  { key: 'showDemoPortalSwitcher', label: 'Show Demo Portal Preview Switcher' },
                  { key: 'footerShowQuickLinks', label: 'Footer: Quick Navigation Links' },
                  { key: 'footerShowPrograms', label: 'Footer: Training Programs Column' },
                  { key: 'footerShowHours', label: 'Footer: Operating Hours Column' },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2 text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(
                        gs.behaviour[opt.key as keyof typeof gs.behaviour]
                      )}
                      onChange={(e) =>
                        updateGlobalSettings((prev) => ({
                          ...prev,
                          behaviour: { ...prev.behaviour, [opt.key]: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-[#DC2626]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              <div className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-3 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gs.behaviour.maintenanceNotice.enabled}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        behaviour: {
                          ...prev.behaviour,
                          maintenanceNotice: {
                            ...prev.behaviour.maintenanceNotice,
                            enabled: e.target.checked,
                          },
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                  <span>Public Holiday / Maintenance Notice</span>
                </label>
                <textarea
                  rows={3}
                  maxLength={220}
                  value={gs.behaviour.maintenanceNotice.message}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      behaviour: {
                        ...prev.behaviour,
                        maintenanceNotice: {
                          ...prev.behaviour.maintenanceNotice,
                          message: e.target.value,
                        },
                      },
                    }))
                  }
                  placeholder="Optional notice banner shown across public routes (e.g., Holiday hours or facility update)."
                  className="w-full rounded border border-[#303030] bg-[#181818] p-2 text-white text-xs"
                />
              </div>
            </div>
          </div>

          {/* Public Feature Availability */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-bold uppercase text-white">
              Global Feature Availability Toggles
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                {
                  key: 'onlineMembershipSignup',
                  title: 'Online Membership Sign-Up',
                  desc: 'Enables /signup registration & Join CTA conversion flows.',
                },
                {
                  key: 'onlineEnquiryForms',
                  title: 'Public Enquiry Forms',
                  desc: 'Enables lead capture forms on Home & Contact pages.',
                },
                {
                  key: 'showPricingOnPublicSite',
                  title: 'Display Membership Pricing',
                  desc: 'Shows live plan rates on Home & /membership page.',
                },
                {
                  key: 'showClassSchedulePublic',
                  title: 'Public Class Schedule',
                  desc: 'Keeps /schedule timetable publicly browsable.',
                },
                {
                  key: 'showGalleryPublic',
                  title: 'Public Gym Gallery',
                  desc: 'Keeps /gallery media showcase enabled for visitors.',
                },
                {
                  key: 'showTestimonialsPublic',
                  title: 'Published Testimonials',
                  desc: 'Displays approved member stories on Home.',
                },
                {
                  key: 'showQrEntranceFeature',
                  title: 'QR Gate Entrance Feature',
                  desc: 'Allows QR /attendance gate entrance routing.',
                },
                {
                  key: 'showWhatsappCta',
                  title: 'WhatsApp Desk Action',
                  desc: 'Displays WhatsApp contact actions across public pages.',
                },
              ].map((feat) => {
                const k = feat.key as keyof typeof gs.behaviour.features;
                const enabled = gs.behaviour.features[k];
                return (
                  <label
                    key={feat.key}
                    className={`rounded-xl border p-3.5 space-y-1.5 cursor-pointer transition-colors ${
                      enabled
                        ? 'border-[#303030] bg-[#101010]'
                        : 'border-[#262626] bg-[#0D0D0D] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{feat.title}</span>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          updateGlobalSettings((prev) => ({
                            ...prev,
                            behaviour: {
                              ...prev.behaviour,
                              features: {
                                ...prev.behaviour.features,
                                [k]: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                    </div>
                    <p className="text-[11px] text-[#A3A3A3]">{feat.desc}</p>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Unified Homepage Section Visibility Sync */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-bold uppercase text-white">
                  Homepage Sections Visibility
                </h4>
                <p className="text-xs text-[#A3A3A3]">
                  Synced directly with the Website Content Manager — toggling here updates the same unified bundle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('website')}
                className="rounded-lg border border-[#303030] bg-[#101010] px-3 py-1.5 text-xs font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer"
              >
                Edit Section Copy &amp; Media
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {WEBSITE_SECTION_META.map((sec) => {
                const visible = workingBundle.sectionVisibility[sec.key] !== false;
                return (
                  <label
                    key={sec.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#2C2C2C] bg-[#101010] px-3 py-2.5 cursor-pointer"
                  >
                    <div>
                      <p className="font-bold text-white">{sec.label}</p>
                      <p className="text-[10px] text-[#8E8E8E]">{sec.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={(e) => {
                        setWorkingBundle((prev) => ({
                          ...prev,
                          sectionVisibility: {
                            ...prev.sectionVisibility,
                            [sec.key]: e.target.checked,
                          },
                        }));
                        setHasLocalEdits(true);
                      }}
                      className="h-4 w-4 accent-[#DC2626] shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. BRANDING & ANNOUNCEMENTS */}
      {subTab === 'branding' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-bold uppercase text-white">
              Browser Title, SEO Metadata &amp; Live Announcement Banner
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Browser Tab Title Template
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={gs.branding.browserTitleTemplate}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      branding: { ...prev.branding, browserTitleTemplate: e.target.value },
                    }))
                  }
                  placeholder="{gymName} — {tagline}"
                  className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white"
                />
                <p className="text-[11px] text-[#8E8E8E] mt-1">
                  Variables: <code>{'{gymName}'}</code>, <code>{'{tagline}'}</code> · Preview:{' '}
                  <strong className="text-white">{resolvedBrowserTitlePreview}</strong>
                </p>
              </div>
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Global Meta / Search Description
                </label>
                <textarea
                  rows={2}
                  maxLength={260}
                  value={gs.branding.metaDescription}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      branding: { ...prev.branding, metaDescription: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#303030] bg-[#101010] p-2.5 text-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#2C2C2C] bg-[#101010] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-bold uppercase text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gs.branding.announcementBar.enabled}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        branding: {
                          ...prev.branding,
                          announcementBar: {
                            ...prev.branding.announcementBar,
                            enabled: e.target.checked,
                          },
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                  <span>Enable Global Top Announcement Bar (Visitor Website)</span>
                </label>
                <select
                  value={gs.branding.announcementBar.tone}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      branding: {
                        ...prev.branding,
                        announcementBar: {
                          ...prev.branding.announcementBar,
                          tone: e.target.value as 'accent' | 'neutral' | 'warning',
                        },
                      },
                    }))
                  }
                  className="h-8 rounded border border-[#303030] bg-[#181818] px-2 text-white"
                >
                  <option value="accent">Brand Accent Banner</option>
                  <option value="warning">Amber Alert Banner</option>
                  <option value="neutral">Charcoal Minimal Banner</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6">
                  <label className="block font-semibold uppercase text-[#A3A3A3] mb-1">
                    Announcement Message
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={gs.branding.announcementBar.message}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        branding: {
                          ...prev.branding,
                          announcementBar: {
                            ...prev.branding.announcementBar,
                            message: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="New Summer Transformation Batch Open — Zero Joining Fee This Week!"
                    className="h-9 w-full rounded border border-[#303030] bg-[#181818] px-2.5 text-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold uppercase text-[#A3A3A3] mb-1">
                    Button Label
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={gs.branding.announcementBar.ctaLabel}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        branding: {
                          ...prev.branding,
                          announcementBar: {
                            ...prev.branding.announcementBar,
                            ctaLabel: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="View Plans"
                    className="h-9 w-full rounded border border-[#303030] bg-[#181818] px-2.5 text-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold uppercase text-[#A3A3A3] mb-1">
                    Button Target Route
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={gs.branding.announcementBar.ctaLink}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        branding: {
                          ...prev.branding,
                          announcementBar: {
                            ...prev.branding.announcementBar,
                            ctaLink: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="/membership"
                    className="h-9 w-full rounded border border-[#303030] bg-[#181818] px-2.5 font-mono text-[#B8B8B8]"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-3.5 text-xs text-[#B8B8B8]">
              Gym Logo, Business Name (<strong className="text-white">{businessProfile.gymName}</strong>), Phone, WhatsApp, Email, Address, Google Maps URL, and Social Handles remain centrally synced in the{' '}
              <strong className="text-white">Business Profile</strong> &amp; <strong className="text-white">Opening Hours</strong> tabs above so there is never duplicate business data.
            </div>
          </div>
        </div>
      )}

      {/* 4. MEMBER & STAFF PORTALS */}
      {subTab === 'portals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Member Portal Config */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-bold uppercase text-white">
              Member Portal Configuration
            </h4>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Portal Title
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={gs.portals.memberPortal.portalTitle}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          memberPortal: {
                            ...prev.portals.memberPortal,
                            portalTitle: e.target.value,
                          },
                        },
                      }))
                    }
                    className="h-9 w-full rounded border border-[#303030] bg-[#101010] px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Welcome Eyebrow
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={gs.portals.memberPortal.welcomeEyebrow}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          memberPortal: {
                            ...prev.portals.memberPortal,
                            welcomeEyebrow: e.target.value,
                          },
                        },
                      }))
                    }
                    className="h-9 w-full rounded border border-[#303030] bg-[#101010] px-2.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Member Welcome Headline
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={gs.portals.memberPortal.welcomeHeadline}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      portals: {
                        ...prev.portals,
                        memberPortal: {
                          ...prev.portals.memberPortal,
                          welcomeHeadline: e.target.value,
                        },
                      },
                    }))
                  }
                  className="h-9 w-full rounded border border-[#303030] bg-[#101010] px-2.5 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Member Welcome Subtitle
                </label>
                <textarea
                  rows={2}
                  maxLength={220}
                  value={gs.portals.memberPortal.welcomeSubtitle}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      portals: {
                        ...prev.portals,
                        memberPortal: {
                          ...prev.portals.memberPortal,
                          welcomeSubtitle: e.target.value,
                        },
                      },
                    }))
                  }
                  className="w-full rounded border border-[#303030] bg-[#101010] p-2.5 text-white"
                />
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Optional Member Portal Accent Override
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={gs.portals.memberPortal.accentColor || gs.theme.colors.primary}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          memberPortal: {
                            ...prev.portals.memberPortal,
                            accentColor: e.target.value.toUpperCase(),
                          },
                        },
                      }))
                    }
                    className="h-9 w-10 rounded border border-[#303030] bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Inherit Primary Theme Accent"
                    value={gs.portals.memberPortal.accentColor}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          memberPortal: {
                            ...prev.portals.memberPortal,
                            accentColor: e.target.value.toUpperCase(),
                          },
                        },
                      }))
                    }
                    className="h-9 flex-1 rounded border border-[#303030] bg-[#101010] px-2.5 font-mono text-white"
                  />
                  {gs.portals.memberPortal.accentColor && (
                    <button
                      type="button"
                      onClick={() =>
                        updateGlobalSettings((prev) => ({
                          ...prev,
                          portals: {
                            ...prev.portals,
                            memberPortal: { ...prev.portals.memberPortal, accentColor: '' },
                          },
                        }))
                      }
                      className="h-9 rounded border border-[#303030] bg-[#101010] px-2.5 text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Inherit
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {[
                  { key: 'showQrCheckInCard', label: 'Show QR Gate Check-In Card' },
                  { key: 'showCrowdOccupancyWidget', label: 'Show Live Crowd Indicator' },
                  { key: 'showWorkoutLibrary', label: 'Enable Workout Library Tab' },
                  { key: 'showClassBooking', label: 'Enable Class Booking Tab' },
                  { key: 'showSupportHub', label: 'Enable Member Support Tab' },
                ].map((opt) => {
                  const k = opt.key as keyof typeof gs.portals.memberPortal;
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#101010] p-2.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(gs.portals.memberPortal[k])}
                        onChange={(e) =>
                          updateGlobalSettings((prev) => ({
                            ...prev,
                            portals: {
                              ...prev.portals,
                              memberPortal: {
                                ...prev.portals.memberPortal,
                                [k]: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                      <span className="text-white">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Staff Portal Config */}
          <div className="rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-bold uppercase text-white">
              Staff &amp; Owner Portal Configuration
            </h4>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Sidebar Portal Badge
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={gs.portals.staffPortal.portalBadge}
                  onChange={(e) =>
                    updateGlobalSettings((prev) => ({
                      ...prev,
                      portals: {
                        ...prev.portals,
                        staffPortal: {
                          ...prev.portals.staffPortal,
                          portalBadge: e.target.value,
                        },
                      },
                    }))
                  }
                  className="h-9 w-full rounded border border-[#303030] bg-[#101010] px-2.5 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Owner Console Title
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={gs.portals.staffPortal.ownerWorkspaceTitle}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          staffPortal: {
                            ...prev.portals.staffPortal,
                            ownerWorkspaceTitle: e.target.value,
                          },
                        },
                      }))
                    }
                    className="h-9 w-full rounded border border-[#303030] bg-[#101010] px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                    Staff Workspace Title
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={gs.portals.staffPortal.staffWorkspaceTitle}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          staffPortal: {
                            ...prev.portals.staffPortal,
                            staffWorkspaceTitle: e.target.value,
                          },
                        },
                      }))
                    }
                    className="h-9 w-full rounded border border-[#303030] bg-[#101010] px-2.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold uppercase text-[#B8B8B8] mb-1">
                  Optional Staff Portal Accent Override
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={gs.portals.staffPortal.accentColor || gs.theme.colors.primary}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          staffPortal: {
                            ...prev.portals.staffPortal,
                            accentColor: e.target.value.toUpperCase(),
                          },
                        },
                      }))
                    }
                    className="h-9 w-10 rounded border border-[#303030] bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Inherit Primary Theme Accent"
                    value={gs.portals.staffPortal.accentColor}
                    onChange={(e) =>
                      updateGlobalSettings((prev) => ({
                        ...prev,
                        portals: {
                          ...prev.portals,
                          staffPortal: {
                            ...prev.portals.staffPortal,
                            accentColor: e.target.value.toUpperCase(),
                          },
                        },
                      }))
                    }
                    className="h-9 flex-1 rounded border border-[#303030] bg-[#101010] px-2.5 font-mono text-white"
                  />
                  {gs.portals.staffPortal.accentColor && (
                    <button
                      type="button"
                      onClick={() =>
                        updateGlobalSettings((prev) => ({
                          ...prev,
                          portals: {
                            ...prev.portals,
                            staffPortal: { ...prev.portals.staffPortal, accentColor: '' },
                          },
                        }))
                      }
                      className="h-9 rounded border border-[#303030] bg-[#101010] px-2.5 text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Inherit
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                {[
                  { key: 'compactNavigation', label: 'Compact Staff Sidebar Spacing' },
                  { key: 'showQuickSearch', label: 'Show Global Header Quick Member Search' },
                  { key: 'showShiftClockBanner', label: 'Show Staff Shift Duty Banner' },
                ].map((opt) => {
                  const k = opt.key as keyof typeof gs.portals.staffPortal;
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2 rounded-lg border border-[#2C2C2C] bg-[#101010] p-2.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(gs.portals.staffPortal[k])}
                        onChange={(e) =>
                          updateGlobalSettings((prev) => ({
                            ...prev,
                            portals: {
                              ...prev.portals,
                              staffPortal: {
                                ...prev.portals.staffPortal,
                                [k]: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                      <span className="text-white">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. VERSIONS & SCOPE BOUNDARY */}
      {subTab === 'versions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Published Config Versions */}
          <div className="lg:col-span-7 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <div>
              <h4 className="font-display text-lg font-bold uppercase text-white">
                Published Configuration History &amp; Rollback
              </h4>
              <p className="text-xs text-[#A3A3A3]">
                Every live publish writes an immutable snapshot to <code>websiteConfigVersions</code>. Restore any previous snapshot into Draft for safe inspection before republishing.
              </p>
            </div>

            {historyLoading ? (
              <p className="text-xs text-[#A3A3A3]">Loading published snapshots...</p>
            ) : versionHistory.length === 0 ? (
              <div className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-4 text-xs text-[#A3A3A3]">
                No published snapshots recorded yet. Click <strong>Publish Live</strong> above to create your first auditable configuration version.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {versionHistory.map((ver, idx) => (
                  <div
                    key={ver.versionId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2C2C2C] bg-[#101010] p-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: ver.primaryColor }}
                        />
                        <span className="font-bold text-white">{ver.changeSummary}</span>
                        {idx === 0 && (
                          <span className="rounded bg-[#062E22] border border-[#065F46] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#34D399]">
                            Latest Live
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#A3A3A3]">
                        {formatDateTime(ver.publishedAtIso)} · By {ver.publishedByName} · Preset:{' '}
                        <span className="font-mono text-white">{ver.themePresetId}</span> · Font:{' '}
                        <span className="text-white">{ver.displayFont}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={restoringVersionId === ver.versionId}
                      onClick={() => handleRestoreVersion(ver.versionId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-1.5 text-[11px] font-semibold uppercase text-white hover:border-[#DC2626] cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>
                        {restoringVersionId === ver.versionId ? 'Restoring...' : 'Restore to Draft'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Runtime vs Developer Scope Reference */}
          <div className="lg:col-span-5 rounded-xl border border-[#303030] bg-[#181818] p-4 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-bold uppercase text-white flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#EF4444]" />
              <span>Owner Runtime vs Developer Code Scope</span>
            </h4>
            <p className="text-xs text-[#A3A3A3]">
              Website appearance, content, navigation, feature availability, branding, portals, policies, and business profile update safely at runtime via Firestore. Core build &amp; security infrastructure remain developer-managed:
            </p>
            <div className="space-y-2.5 text-xs">
              {DEVELOPER_MANAGED_CONFIG_AREAS.map((item) => (
                <div
                  key={item.area}
                  className="rounded-lg border border-[#2C2C2C] bg-[#101010] p-3 space-y-1"
                >
                  <p className="font-bold text-white">{item.area}</p>
                  <p className="font-mono text-[10px] text-[#EF4444]">{item.location}</p>
                  <p className="text-[11px] text-[#A3A3A3]">{item.whyDeveloperOnly}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Publish Confirmation Modal */}
      {showPublishModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Publish Global Website Configuration"
        >
          <div className="w-full max-w-md rounded-xl border border-[#303030] bg-[#181818] p-5 space-y-4 text-xs shadow-2xl">
            <h4 className="font-display text-lg font-bold uppercase text-white">
              Publish Global Configuration Live?
            </h4>
            <p className="text-[#B8B8B8] leading-relaxed">
              This atomically updates <code>websitePublic/live</code>, clears draft status on{' '}
              <code>websiteAdmin/draft</code>, and records an immutable snapshot in{' '}
              <code>websiteConfigVersions</code>. Every visitor, member, and staff session updates immediately.
            </p>
            <div>
              <label className="block font-semibold uppercase text-[#A3A3A3] mb-1">
                Publish Change Summary (Audit Log)
              </label>
              <input
                type="text"
                maxLength={180}
                value={publishSummaryInput}
                onChange={(e) => setPublishSummaryInput(e.target.value)}
                placeholder="e.g., Switched to Steel Cobalt theme & updated header CTAs"
                className="h-10 w-full rounded-lg border border-[#303030] bg-[#101010] px-3 text-white focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[#2C2C2C] pt-3">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="h-9 rounded-lg border border-[#303030] bg-[#101010] px-4 font-semibold uppercase text-[#B8B8B8] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublishLiveClick}
                className="h-9 rounded-lg bg-[#DC2626] px-4 font-bold uppercase text-white hover:bg-[#EF4444] cursor-pointer disabled:opacity-50"
              >
                {publishing ? 'Publishing...' : 'Confirm & Publish Live'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
