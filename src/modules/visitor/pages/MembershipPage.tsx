import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  Flame,
  Gift,
  Info,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  UserCheck,
  Users,
} from 'lucide-react';
import { SelectedPlanBanner } from '../../../components/auth/SelectedPlanBanner';
import { EditorSectionOverlay } from '../../../components/layout/EditorSectionOverlay';
import { resolveWebsiteAssetUrl } from '../../../lib/websiteAssets';
import { useAuth } from '../../../context/AuthContext';
import { useGymPolicies } from '../../../context/GymPoliciesContext';
import { useRouter } from '../../../context/RouterContext';
import { useWebsiteContent } from '../../../context/WebsiteContentContext';
import { isPlanRestrictedByLadiesBatch } from '../../../data/gymPolicies';
import {
  ExtendedMembershipPlan,
  MEMBERSHIP_BENEFITS,
  MEMBERSHIP_FAQS,
  MEMBERSHIP_PROMOTIONS,
} from '../../../data/membershipData';
import { useManagedMembershipPlans } from '../../../lib/managedPlansUtils';
import { WebsiteSectionKey } from '../../../types/website';

type TierFilter = 'all' | 'individual' | 'group';

const HERO_PERKS = [
  '100% ON-SITE ACCESS',
  'CERTIFIED FLOOR COACHES',
  'FLEXIBLE GROUP TIERS',
  'STEAM + RECOVERY ACCESS',
];

const BENEFIT_ICONS: Record<string, React.ReactNode> = {
  'free-weights': <Dumbbell className="h-4 w-4" />,
  'floor-guidance': <UserCheck className="h-4 w-4" />,
  'studio-classes': <Users className="h-4 w-4" />,
  'gym-amenities': <ShieldCheck className="h-4 w-4" />,
  'steam-bath': <Flame className="h-4 w-4" />,
};

interface MembershipPageProps {
  editorMode?: boolean;
  onEditSection?: (key: WebsiteSectionKey) => void;
  onOpenContentTab?: (tab: 'plans' | 'about_contact') => void;
  onNavigateEditorPage?: (route: string) => void;
}

export const MembershipPage: React.FC<MembershipPageProps> = ({
  editorMode = false,
  onEditSection,
  onOpenContentTab,
  onNavigateEditorPage,
}) => {
  const { openInquiryModal, selectedPlan, setSelectedPlan, navigate } = useRouter();
  const { user, profile, waiverAgreement, isDemoOverride } = useAuth();
  const { policies, businessProfile } = useGymPolicies();
  const { activeContent } = useWebsiteContent();
  const globalFeatures = activeContent.globalSettings.behaviour.features;
  const {
    effectivePlans,
    loading: plansLoading,
    error: plansError,
  } = useManagedMembershipPlans({ onlyPublicVisible: true });

  const [filter, setFilter] = useState<TierFilter>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const filteredPlans = effectivePlans.filter((plan) => {
    if (filter === 'all') return true;
    return plan.category === filter;
  });

  const scrollToElement = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const proceedToCheckout = () => {
    if (!user && !isDemoOverride) {
      navigate('/signup?redirect=/membership');
      return;
    }
    if (isDemoOverride && !user) {
      navigate('/checkout');
      return;
    }
    if (!profile?.profileCompleted) {
      navigate('/onboarding/profile');
      return;
    }
    if (!waiverAgreement) {
      navigate('/onboarding/waiver');
      return;
    }
    navigate('/checkout');
  };

  const handleChoosePlan = (plan: ExtendedMembershipPlan) => {
    if (editorMode) {
      onOpenContentTab?.('plans');
      return;
    }
    if (!globalFeatures.onlineMembershipSignup) {
      openInquiryModal({
        mode: 'membership',
        planId: plan.id,
        subjectLabel: `${plan.tierName} (${plan.priceDisplay})`,
      });
      return;
    }
    setSelectedPlan({
      id: plan.id,
      tierName: plan.tierName,
      durationLabel: plan.durationLabel,
      priceDisplay: plan.priceDisplay,
      amountInr: plan.amountInr,
      peopleCovered: plan.peopleCovered,
      billingNote: plan.billingNote,
    });

    if (!user && !isDemoOverride) {
      navigate('/signup?redirect=/membership');
      return;
    }
    if (isDemoOverride && !user) {
      navigate('/checkout');
      return;
    }
    if (!profile?.profileCompleted) {
      navigate('/onboarding/profile');
      return;
    }
    if (!waiverAgreement) {
      navigate('/onboarding/waiver');
      return;
    }
    navigate('/checkout');
  };

  return (
    <div className="bg-[#090909] text-[#FFFFFF]">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[#1E1E1E] bg-[#0A0A0A]">
        <div className="absolute inset-0 z-0">
          <img
            src={
              resolveWebsiteAssetUrl(activeContent.sections.hero.backgroundImageUrl) ||
              resolveWebsiteAssetUrl('/src/assets/images/hero_gym_floor_1795614767619.jpg')
            }
            alt={activeContent.sections.hero.backgroundImageAlt || 'Gym Revolution training floor'}
            className="h-full w-full object-cover object-center grayscale contrast-125 brightness-[0.26]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#090909]/85 via-[#090909]/70 to-[#090909]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(220,38,38,0.12)_0%,transparent_55%)]" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 pb-12 sm:pt-20 sm:pb-16 text-center">
          <div className="inline-flex items-center gap-2 rounded border border-[#27272A] bg-[#141414]/90 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4D4D8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
            <span>TRANSPARENT MEMBERSHIP OPTIONS • NO HIDDEN FEES</span>
          </div>

          <h1 className="mt-6 font-display text-4xl sm:text-6xl lg:text-[68px] font-bold uppercase tracking-tight leading-[0.95] text-[#FFFFFF]">
            YOUR FITNESS REVOLUTION
            <span className="block text-[#DC2626]">STARTS HERE.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-[#A1A1AA]">
            Find the membership that fits your fitness journey. Choose your plan and take the first
            step towards a stronger, uncompromising you.
          </p>

          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => scrollToElement('membership-tiers')}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer"
            >
              <span>EXPLORE MEMBERSHIP PLANS</span>
              <ArrowDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => scrollToElement('membership-faqs')}
              className="inline-flex w-full sm:w-auto items-center justify-center rounded border border-[#2D2D32] bg-[#141414]/90 hover:border-[#FFFFFF] px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer"
            >
              MEMBERSHIP FAQS
            </button>
          </div>

          {/* Bottom 4 Micro-Perks Strip */}
          <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 lg:grid-cols-4 gap-3">
            {HERO_PERKS.map((perk) => (
              <div
                key={perk}
                className="flex items-center justify-center gap-2 rounded border border-[#242428] bg-[#121212]/90 px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#E4E4E7]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                <span>{perk}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FACILITY TRANSPARENCY NOTICE */}
      <section className="border-b border-[#1E1E1E] bg-[#0B0B0B] py-4">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-start gap-3 rounded-lg border border-[#242428] bg-[#121212] px-4 py-3 text-xs leading-relaxed text-[#A1A1AA]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            <p>
              <span className="font-bold uppercase tracking-wider text-[#FFFFFF]">
                FACILITY TRANSPARENCY NOTICE:
              </span>{' '}
              Rates displayed reflect active {businessProfile.gymName} packages. Final seasonal
              discounts and promotional offers are subject to gym confirmation and active training
              slot availability at {businessProfile.address}.
            </p>
          </div>
        </div>
      </section>

      {/* MEMBERSHIP TIERS */}
      <section
        id="membership-tiers"
        className="scroll-mt-24 border-b border-[#1E1E1E] bg-[#090909] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorSectionOverlay
            editorMode={editorMode}
            label="Live Membership Plans (Synced with Membership Manager)"
            actionLabel="Manage Plans & Pricing"
            onEdit={() => onOpenContentTab?.('plans')}
            secondaryAction={
              onEditSection
                ? { label: 'Edit Homepage Membership Copy', onClick: () => onEditSection('membership') }
                : undefined
            }
          />
          {selectedPlan && !editorMode && (
            <SelectedPlanBanner
              allowClear
              className="mb-8"
              action={
                <button
                  type="button"
                  onClick={proceedToCheckout}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{user || isDemoOverride ? 'Continue to Checkout' : 'Sign In to Checkout'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              }
            />
          )}

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
                DISCIPLINE • POWER • TENACITY
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#FFFFFF]">
                MEMBERSHIP TIERS
              </h2>
              <p className="mt-2 max-w-xl text-sm text-[#A1A1AA]">
                Select the plan that matches your training goals. Rates are transparent,
                structured, and geared towards elite conditioning.
              </p>
            </div>

            {/* Tier Category Filter */}
            <div
              role="tablist"
              aria-label="Filter membership tiers"
              className="inline-flex self-start md:self-auto items-center rounded-lg border border-[#27272A] bg-[#121212] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                onClick={() => setFilter('all')}
                className={`rounded px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  filter === 'all'
                    ? 'bg-[#26262B] text-[#FFFFFF]'
                    : 'text-[#8E8E93] hover:text-[#FFFFFF]'
                }`}
              >
                ALL TIERS ({effectivePlans.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'individual'}
                onClick={() => setFilter('individual')}
                className={`rounded px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  filter === 'individual'
                    ? 'bg-[#26262B] text-[#FFFFFF]'
                    : 'text-[#8E8E93] hover:text-[#FFFFFF]'
                }`}
              >
                INDIVIDUAL
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'group'}
                onClick={() => setFilter('group')}
                className={`rounded px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  filter === 'group'
                    ? 'bg-[#26262B] text-[#FFFFFF]'
                    : 'text-[#8E8E93] hover:text-[#FFFFFF]'
                }`}
              >
                GROUP &amp; DUO
              </button>
            </div>
          </div>

          {/* Plan Cards Grid with Global Pricing Visibility Gate + Loading / Error / Empty States */}
          {!globalFeatures.showPricingOnPublicSite && !editorMode ? (
            <div className="rounded-xl border border-[#27272A] bg-[#141414] p-8 sm:p-10 text-center space-y-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
                IN-CLUB MEMBERSHIP DESK
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#FFFFFF]">
                Membership Packages Available at Reception
              </h3>
              <p className="mx-auto max-w-xl text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                Public pricing tiers are currently provided directly by our membership advisors at {businessProfile.gymName}. Contact our front desk for personalized package quotes and trial access.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    openInquiryModal({
                      mode: 'membership',
                      subjectLabel: 'Membership Pricing & Package Consultation',
                    })
                  }
                  className="inline-flex items-center gap-2 rounded bg-[#DC2626] hover:bg-[#EF4444] px-6 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Request Membership Pricing</span>
                </button>
              </div>
            </div>
          ) : plansLoading && effectivePlans.length === 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="rounded-xl border border-[#27272A] bg-[#141414] p-7 animate-pulse space-y-4"
                >
                  <div className="h-4 w-24 rounded bg-[#27272A]" />
                  <div className="h-7 w-48 rounded bg-[#27272A]" />
                  <div className="h-4 w-full rounded bg-[#27272A]" />
                  <div className="h-16 w-full rounded bg-[#0B0B0B]" />
                  <div className="h-24 w-full rounded bg-[#1B1B1F]" />
                </div>
              ))}
            </div>
          ) : plansError && effectivePlans.length === 0 ? (
            <div className="rounded-xl border border-[#7F1D1D] bg-[#1B0A0C] p-8 text-center space-y-2">
              <p className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                Unable to Load Membership Plans
              </p>
              <p className="text-xs text-[#FCA5A5] max-w-md mx-auto">
                {plansError} Please refresh the page or contact our front desk for live rates.
              </p>
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2E2E34] bg-[#121212] p-10 text-center space-y-3">
              <p className="font-display text-xl font-bold uppercase text-[#FFFFFF]">
                {effectivePlans.length === 0
                  ? 'No Public Membership Plans Available'
                  : 'No Plans Match Selected Tier Filter'}
              </p>
              <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">
                {effectivePlans.length === 0
                  ? 'Membership packages are currently being updated by gym management. Contact our reception for current rates.'
                  : 'Try viewing all tiers to see every currently published membership package.'}
              </p>
              {filter !== 'all' && effectivePlans.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="rounded border border-[#2E2E34] bg-[#1F1F24] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#DC2626] cursor-pointer"
                >
                  Show All Membership Tiers
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {filteredPlans.map((plan) => {
              const isWide = Boolean(plan.wideSplit);

              if (isWide) {
                return (
                  <div
                    key={plan.id}
                    className="lg:col-span-2 rounded-xl border border-[#27272A] bg-[#141414] hover:border-[#3F3F46] p-6 sm:p-7 flex flex-col justify-center transition-colors"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded border border-[#2E2E34] bg-[#1B1B1F] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4D4D8]">
                            {plan.termBadge}
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC2626]">
                            {plan.tierLabel}
                          </span>
                        </div>

                        <h3 className="mt-4 font-display text-2xl sm:text-[28px] font-bold uppercase text-[#FFFFFF]">
                          {plan.tierName}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                          {plan.description}
                        </p>

                        <div className="mt-5 rounded-lg border border-[#242428] bg-[#0B0B0B] p-4">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#DC2626]">
                            {plan.priceSubLabel}
                          </p>
                          <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                            <span className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] tabular-nums">
                              {plan.priceDisplay}
                            </span>
                            <span className="text-xs text-[#8E8E93]">{plan.priceSuffix}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex h-full flex-col justify-between gap-6">
                        <ul className="space-y-3 text-xs text-[#D4D4D8]">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2.5">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>

                        <button
                          type="button"
                          onClick={() => handleChoosePlan(plan)}
                          className="w-full rounded border border-[#2E2E34] bg-[#1F1F24] hover:border-[#DC2626] hover:bg-[#DC2626] py-3 px-4 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer"
                        >
                          {plan.ctaLabel}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={plan.id}
                  className={`relative rounded-xl p-6 sm:p-7 flex flex-col justify-between transition-colors ${
                    plan.highlighted
                      ? 'border-2 border-[#DC2626] bg-[#141414]'
                      : 'border border-[#27272A] bg-[#141414] hover:border-[#3F3F46]'
                  }`}
                >
                  {plan.topBadge && (
                    <div
                      className={`absolute -top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded px-3 py-1 text-[9px] font-bold uppercase tracking-[0.16em] whitespace-nowrap ${
                        plan.highlighted
                          ? 'bg-[#DC2626] text-[#FFFFFF]'
                          : 'border border-[#323238] bg-[#1B1B1F] text-[#E4E4E7]'
                      }`}
                    >
                      {plan.highlighted && <Star className="h-2.5 w-2.5 fill-current" />}
                      <span>{plan.topBadge}</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${
                          plan.highlighted
                            ? 'border border-[#5A181D] bg-[#220B0D] text-[#EF4444]'
                            : 'border border-[#2E2E34] bg-[#1B1B1F] text-[#D4D4D8]'
                        }`}
                      >
                        {plan.termBadge}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8E8E93]">
                        {plan.tierLabel}
                      </span>
                    </div>

                    <h3 className="mt-4 font-display text-2xl sm:text-[26px] font-bold uppercase text-[#FFFFFF]">
                      {plan.tierName}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                      {plan.description}
                    </p>

                    <div className="mt-5 rounded-lg border border-[#242428] bg-[#0B0B0B] p-4">
                      <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#DC2626]">
                        {plan.priceSubLabel}
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                        <span className="font-display text-3xl sm:text-4xl font-bold text-[#FFFFFF] tabular-nums">
                          {plan.priceDisplay}
                        </span>
                        <span className="text-xs text-[#8E8E93]">{plan.priceSuffix}</span>
                      </div>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-xs text-[#D4D4D8]">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    {isPlanRestrictedByLadiesBatch(plan.id, policies) ? (
                      <div className="mt-4 rounded-lg border border-[#DC2626]/60 bg-[#1B0B0D] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#FCA5A5]">
                        <p className="font-bold uppercase tracking-wider text-[#FFFFFF]">
                          {policies.ladiesRestriction.title} ({policies.ladiesRestriction.windowLabel})
                        </p>
                        <p className="mt-1 text-[#D4D4D8]">{policies.ladiesRestriction.summary}</p>
                      </div>
                    ) : (
                      plan.availabilityNote && (
                        <div className="mt-4 flex items-center gap-2 rounded border border-[#26262B] bg-[#0E0E10] px-3 py-2 text-[11px] text-[#A1A1AA]">
                          <Info className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                          <span>{plan.availabilityNote}</span>
                        </div>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleChoosePlan(plan)}
                    className={`mt-6 w-full rounded py-3 px-4 text-[11px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                      plan.highlighted
                        ? 'bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-[#FFFFFF]'
                        : 'border border-[#2E2E34] bg-[#1F1F24] hover:border-[#DC2626] hover:bg-[#DC2626] text-[#FFFFFF]'
                    }`}
                  >
                    {plan.ctaLabel}
                  </button>
                </div>
              );
            })}
            </div>
          )}
        </div>
      </section>

      {/* WHAT EVERY MEMBERSHIP INCLUDES */}
      <section className="border-b border-[#1E1E1E] bg-[#0B0B0B] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
              CORE FACILITY PRIVILEGES
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#FFFFFF]">
              WHAT EVERY MEMBERSHIP INCLUDES
            </h2>
            <p className="mt-2 text-sm text-[#A1A1AA]">
              Every athlete joining {businessProfile.gymName} enjoys unrivaled access to precision equipment
              and high-discipline facilities.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {MEMBERSHIP_BENEFITS.map((benefit) => (
              <div
                key={benefit.id}
                className="rounded-xl border border-[#242428] bg-[#121212] p-5 flex flex-col justify-between hover:border-[#3F3F46] transition-colors"
              >
                <div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3B181C] bg-[#1D1012] text-[#DC2626]">
                    {BENEFIT_ICONS[benefit.id] || <Sparkles className="h-4 w-4" />}
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold uppercase tracking-wide text-[#FFFFFF]">
                    {benefit.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">{benefit.detail}</p>
                </div>

                <div className="mt-5 border-t border-[#202024] pt-3">
                  <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#71717A]">
                    {benefit.tag}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SPECIAL PROMOTIONS & SEASONAL SAVINGS */}
      <section className="border-b border-[#1E1E1E] bg-[#090909] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
                SAVINGS PROTOCOLS
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#FFFFFF]">
                SPECIAL PROMOTIONS &amp; SEASONAL SAVINGS
              </h2>
              <p className="mt-2 text-sm text-[#A1A1AA]">
                Exclusive opportunities to save on your fitness investment. Inquire at reception or
                select during registration.
              </p>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#71717A] shrink-0">
              RATES AT REGISTRATION • SUBJECT TO OFFER
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {MEMBERSHIP_PROMOTIONS.map((promo, index) => {
              const linkedPlan = promo.planId
                ? effectivePlans.find((p) => p.id === promo.planId)
                : undefined;

              return (
                <div
                  key={promo.id}
                  className="rounded-xl border border-[#242428] bg-[#121212] p-6 flex flex-col justify-between hover:border-[#3F3F46] transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-[#45181D] bg-[#1D1214] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#EF4444]">
                        {promo.badge}
                      </span>
                      {index === 0 ? (
                        <Tag className="h-4 w-4 text-[#52525B]" />
                      ) : index === 1 ? (
                        <Users className="h-4 w-4 text-[#52525B]" />
                      ) : (
                        <Gift className="h-4 w-4 text-[#52525B]" />
                      )}
                    </div>

                    <h3 className="mt-5 font-display text-xl font-bold uppercase text-[#FFFFFF]">
                      {promo.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">{promo.detail}</p>
                  </div>

                  <div className="mt-6 border-t border-[#202024] pt-4 space-y-2.5">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#71717A]">
                      {promo.footer}
                    </p>
                    {linkedPlan && (
                      <button
                        type="button"
                        onClick={() => handleChoosePlan(linkedPlan)}
                        className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#DC2626] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        Choose {linkedPlan.tierName} &rarr;
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* MEMBERSHIP FAQS */}
      <section
        id="membership-faqs"
        className="scroll-mt-24 border-b border-[#1E1E1E] bg-[#0B0B0B] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
              CLARITY &amp; PROTOCOLS
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#FFFFFF]">
              MEMBERSHIP FAQS
            </h2>
            <p className="mt-2 text-sm text-[#A1A1AA]">
              Clear answers to questions regarding onboarding, floor access, and package tiers.
            </p>
          </div>

          <div className="space-y-2.5">
            {MEMBERSHIP_FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              const triggerId = `membership-faq-trigger-${faq.id}`;
              const panelId = `membership-faq-panel-${faq.id}`;
              return (
                <div
                  key={faq.id}
                  className={`rounded-lg border overflow-hidden transition-colors duration-300 ${
                    isOpen
                      ? 'border-[#DC2626]/45 bg-[#151517]'
                      : 'border-[#242428] bg-[#121212] hover:border-[#34343A]'
                  }`}
                >
                  <button
                    type="button"
                    id={triggerId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 text-left hover:bg-[#18181C] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0" />
                      <span className="text-xs sm:text-sm font-semibold tracking-normal text-[#FFFFFF] leading-snug">
                        {faq.question}
                      </span>
                    </div>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'rotate-180 text-[#DC2626]' : 'text-[#8E8E93]'
                      }`}
                    />
                  </button>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    aria-hidden={!isOpen}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div
                        className={`px-5 pb-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isOpen ? 'translate-y-0' : '-translate-y-2'
                        }`}
                      >
                        <div className="border-t border-[#202024] pt-4 text-xs sm:text-sm leading-relaxed text-[#A1A1AA]">
                          {faq.answer}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* READY TO BEGIN CTA BAND */}
      <section className="bg-[#121212] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626]">
              BEGIN THE DISCIPLINE
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#FFFFFF]">
              READY TO BEGIN YOUR FITNESS JOURNEY?
            </h2>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#A1A1AA]">
              Choose your membership tier today and become part of GYM REVOLUTION&apos;s performance
              community. No excuses. Unrivaled consistency.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => scrollToElement('membership-tiers')}
              className="rounded bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer"
            >
              EXPLORE PLANS
            </button>
            <button
              type="button"
              onClick={() => {
                if (editorMode) {
                  onNavigateEditorPage?.('/contact');
                  return;
                }
                openInquiryModal({
                  mode: 'membership',
                  subjectLabel: 'Membership Plans Inquiry',
                });
              }}
              className="inline-flex items-center justify-center gap-2 rounded border border-[#2E2E34] bg-[#19191D] hover:border-[#FFFFFF] px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors cursor-pointer"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>CONTACT RECEPTION</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
