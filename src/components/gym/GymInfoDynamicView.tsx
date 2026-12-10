/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Dumbbell,
  HeartPulse,
  Info,
  PhoneCall,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { GymContentRecord } from '../../types/platform';
import { SmartMediaImage } from '../ui/SmartVideoPlayer';

interface GymInfoDynamicViewProps {
  sections: GymContentRecord[];
  includeDisabledForPreview?: boolean;
  onSelectSection?: (item: GymContentRecord) => void;
}

export function renderGymInfoIcon(iconName?: string): React.ReactNode {
  const cls = 'h-5 w-5 text-[#EF3340]';
  switch (iconName) {
    case 'Building2':
      return <Building2 className={cls} />;
    case 'Dumbbell':
      return <Dumbbell className={cls} />;
    case 'Clock':
      return <Clock className={cls} />;
    case 'Users':
      return <Users className={cls} />;
    case 'CreditCard':
      return <CreditCard className={cls} />;
    case 'ShieldCheck':
      return <ShieldCheck className={cls} />;
    case 'HeartPulse':
      return <HeartPulse className={cls} />;
    case 'PhoneCall':
      return <PhoneCall className={cls} />;
    default:
      return <Info className={cls} />;
  }
}

export const GymInfoDynamicView: React.FC<GymInfoDynamicViewProps> = ({
  sections,
  includeDisabledForPreview = false,
  onSelectSection,
}) => {
  const sorted = [...sections]
    .filter((s) => s.type === 'info' && (includeDisabledForPreview || (s.status === 'published' && s.infoEnabled !== false)))
    .sort((a, b) => (a.infoOrder ?? 999) - (b.infoOrder ?? 999));

  if (sorted.length === 0) {
    return (
      <div className="rounded-2xl border border-[#242424] bg-[#111111] p-10 text-center text-xs text-[#8E8E8E]">
        No facility information sections are currently published.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {sorted.map((sec) => {
        const disabled = sec.infoEnabled === false || sec.status !== 'published';
        const cards = sec.ruleCards || [];

        return (
          <section
            key={sec.contentId}
            className={`rounded-2xl border bg-[#111111] p-6 sm:p-8 space-y-6 ${
              disabled ? 'border-[#332122] opacity-75' : 'border-[#242424]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E1E1E] pb-5">
              <div className="flex items-start gap-3.5 max-w-3xl">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3A1B1D] bg-[#19090A] shrink-0">
                  {renderGymInfoIcon(sec.infoIcon)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#EF3340]">
                    <span>{sec.infoSectionKey ? sec.infoSectionKey.replace(/_/g, ' ') : sec.category}</span>
                    {disabled && (
                      <span className="text-[#FCD34D]">· Hidden / Draft</span>
                    )}
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide text-white mt-0.5">
                    {sec.title}
                  </h3>
                  {sec.description && (
                    <p className="text-xs sm:text-sm text-[#B8B8B8] mt-1.5 leading-relaxed">
                      {sec.description}
                    </p>
                  )}
                </div>
              </div>

              {onSelectSection && (
                <button
                  type="button"
                  onClick={() => onSelectSection(sec)}
                  className="inline-flex h-9 items-center rounded-lg border border-[#2C2C2C] bg-[#171717] px-3.5 text-xs font-semibold uppercase tracking-wider text-white hover:border-[#E11D2E] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open Details
                </button>
              )}
            </div>

            {sec.coverImage && (
              <div className="aspect-[21/9] w-full overflow-hidden rounded-xl border border-[#222] bg-[#0B0B0B]">
                <SmartMediaImage
                  src={sec.coverImage}
                  alt={sec.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {sec.writtenContent && (
              <div className="text-xs sm:text-sm text-[#D4D4D8] leading-relaxed whitespace-pre-line">
                {sec.writtenContent}
              </div>
            )}

            {cards.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl border border-[#232323] bg-[#0B0B0B] p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-display text-sm font-bold uppercase tracking-wide text-white">
                        {card.title}
                      </h4>
                      {card.badge && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#EF3340] whitespace-nowrap shrink-0 tabular-nums">
                          {card.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#B8B8B8] leading-relaxed">{card.description}</p>
                    {card.bullets && card.bullets.length > 0 && (
                      <ul className="space-y-1.5 pt-1 border-t border-[#1B1B1B]">
                        {card.bullets.map((b, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-xs text-[#D4D4D4]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#EF3340] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
