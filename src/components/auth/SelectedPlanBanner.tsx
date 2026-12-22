import React from 'react';
import { CreditCard, X } from 'lucide-react';
import { useRouter } from '../../context/RouterContext';

interface SelectedPlanBannerProps {
  allowClear?: boolean;
  className?: string;
  action?: React.ReactNode;
}

export const SelectedPlanBanner: React.FC<SelectedPlanBannerProps> = ({
  allowClear = false,
  className = '',
  action,
}) => {
  const { selectedPlan, clearSelectedPlan } = useRouter();

  if (!selectedPlan) return null;

  return (
    <div
      className={`rounded-xl border border-[#451417] bg-[#160A0B] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-[#E11D2E]/15 text-[#EF3340] shrink-0">
          <CreditCard className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EF3340]">
            Selected Membership Plan
          </p>
          <p className="font-display text-sm font-bold uppercase tracking-wide text-[#FFFFFF] truncate">
            {selectedPlan.tierName}
          </p>
          <p className="text-xs text-[#B8B8B8] tabular-nums">
            {selectedPlan.durationLabel} &middot; {selectedPlan.priceDisplay}
          </p>
        </div>
      </div>

      {(action || allowClear) && (
        <div className="flex items-center gap-2.5 shrink-0">
          {action}
          {allowClear && (
            <button
              type="button"
              onClick={clearSelectedPlan}
              aria-label="Remove selected plan"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#303030] text-[#B8B8B8] hover:text-[#FFFFFF] hover:border-[#EF3340] transition-colors shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
