import React from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Dumbbell,
  ExternalLink,
  Footprints,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { useGymPolicies } from '../../context/GymPoliciesContext';
import { OPERATING_DAY_ROWS, formatPolicyBullets } from '../../data/gymPolicies';

interface GymRulesSectionProps {
  compact?: boolean;
}

export const GymRulesSection: React.FC<GymRulesSectionProps> = ({ compact = false }) => {
  const { policies } = useGymPolicies();

  const guidelineCards = [
    {
      id: 'footwear',
      title: 'Footwear & Attire',
      icon: <Footprints className="h-5 w-5 text-[#DC2626]" />,
      items: formatPolicyBullets(policies.floorGuidelines.footwear),
    },
    {
      id: 'hygiene',
      title: 'Hygiene & Towels',
      icon: <Sparkles className="h-5 w-5 text-[#DC2626]" />,
      items: formatPolicyBullets(policies.floorGuidelines.hygiene),
    },
    {
      id: 'equipment',
      title: 'Equipment Care',
      icon: <Dumbbell className="h-5 w-5 text-[#DC2626]" />,
      items: formatPolicyBullets(policies.floorGuidelines.equipment),
    },
    {
      id: 'substances',
      title: 'Food & Substances',
      icon: <Ban className="h-5 w-5 text-[#DC2626]" />,
      items: formatPolicyBullets(policies.floorGuidelines.substances),
    },
  ];

  return (
    <section
      id="gym-rules-regulations"
      className={compact ? 'space-y-8' : 'space-y-12'}
      aria-labelledby="gym-rules-heading"
    >
      {/* PART 1: GYM RULES & REGULATIONS */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 sm:p-8 lg:p-10 space-y-8">
        <div className="border-b border-[#202020] pb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#DC2626]/40 bg-[#1A0A0B] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#DC2626] mb-3">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>OFFICIAL FACILITY STANDARDS</span>
          </div>
          <h2
            id="gym-rules-heading"
            className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-wide text-[#FFFFFF]"
          >
            {policies.rulesTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[#B8B8B8] leading-relaxed">
            {policies.rulesSubtitle}
          </p>
        </div>

        {/* 1. Facility Operating Hours */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Clock className="h-5 w-5 text-[#DC2626]" />
              <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wide text-[#FFFFFF]">
                Facility Operating Hours
              </h3>
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E8E]">
              7-Day Weekly Schedule
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {OPERATING_DAY_ROWS.map((row) => {
              const isSunday = row.key === 'sunday';
              return (
                <div
                  key={row.key}
                  className={`rounded-xl p-4 flex flex-col justify-between border transition-colors ${
                    isSunday
                      ? 'border-[#DC2626]/70 bg-[#180A0B]'
                      : 'border-[#242424] bg-[#0B0B0B]'
                  }`}
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#DC2626]">
                      {row.shortLabel}
                    </span>
                    <p className="mt-1 font-display text-sm font-bold uppercase text-[#FFFFFF]">
                      {row.day}
                    </p>
                  </div>
                  <p className="mt-3 pt-3 border-t border-[#1E1E1E] text-xs font-semibold text-[#E5E5E5] tabular-nums">
                    {policies.operatingHours[row.key]}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Membership Requirement + 3. Ladies-Only Timing + 4. Client App Tracking */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Membership Requirement */}
          <div className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-[#DC2626]" />
                <h3 className="font-display text-base font-bold uppercase tracking-wide text-[#FFFFFF]">
                  Membership Requirement
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-[#D4D4D8] leading-relaxed">
                {policies.membershipRequirement}
              </p>
              <div className="pt-2 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                  Daily Group Fitness Classes
                </p>
                <div className="flex flex-wrap gap-2">
                  {policies.groupClassesList.map((cls) => (
                    <span
                      key={cls}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B2B2B] bg-[#141414] px-3 py-1 text-xs font-semibold text-[#FFFFFF]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#DC2626]" />
                      <span>{cls}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <p className="border-t border-[#1D1D1D] pt-3 text-[11px] text-[#8E8E8E]">
              Facility and class entry requires an active and eligible GYM REVOLUTION membership.
            </p>
          </div>

          {/* Highlighted Ladies-Only Restricted Membership Timing */}
          <div className="rounded-xl border-2 border-[#DC2626]/70 bg-[#17090A] p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FFFFFF]">
                  Restricted Plan Policy
                </span>
                <span className="text-xs font-bold text-[#FCA5A5] tabular-nums">
                  {policies.ladiesRestriction.windowLabel}
                </span>
              </div>
              <h3 className="font-display text-base font-bold uppercase tracking-wide text-[#FFFFFF]">
                {policies.ladiesRestriction.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#E5E5E5] leading-relaxed">
                {policies.ladiesRestriction.summary}
              </p>
            </div>
            <p className="border-t border-[#DC2626]/30 pt-3 text-[11px] text-[#FCA5A5]">
              {policies.ladiesRestriction.enabled
                ? 'Applies strictly to selected discounted female plans (such as the Female Annual Offer), not general memberships.'
                : 'Afternoon batch timing restriction is currently lifted by gym management.'}
            </p>
          </div>

          {/* Client App Tracking */}
          <div className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-5 w-5 text-[#DC2626]" />
                <h3 className="font-display text-base font-bold uppercase tracking-wide text-[#FFFFFF]">
                  Client App Tracking
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-[#D4D4D8] leading-relaxed">
                {policies.clientApp.trackingNote}
              </p>
              <p className="text-[11px] text-[#8E8E8E] leading-relaxed">
                Note: The official Android client app operates separately from this web portal.
              </p>
            </div>

            <a
              href={policies.clientApp.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-3 font-display text-xs font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors"
            >
              <span>{policies.clientApp.buttonLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* PART 2: STANDARD GYM FLOOR GUIDELINES */}
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-6 sm:p-8 lg:p-10 space-y-8">
        <div className="border-b border-[#202020] pb-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2626] mb-2">
            FLOOR CONDUCT &amp; HYGIENE
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[#FFFFFF]">
            {policies.floorGuidelines.title}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[#B8B8B8] leading-relaxed">
            {policies.floorGuidelines.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {guidelineCards.map((card) => (
            <div
              key={card.id}
              className="rounded-xl border border-[#242424] bg-[#0B0B0B] p-6 space-y-4 hover:border-[#3A3A3A] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3A1B1D] bg-[#19090A] shrink-0">
                  {card.icon}
                </div>
                <h3 className="font-display text-base font-bold uppercase tracking-wide text-[#FFFFFF]">
                  {card.title}
                </h3>
              </div>

              <ul className="space-y-2.5 text-xs text-[#C4C4C4] leading-relaxed">
                {card.items.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#DC2626] shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
