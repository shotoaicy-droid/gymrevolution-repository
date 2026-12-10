import React from 'react';
import { Info } from 'lucide-react';

interface SampleNoticeProps {
  title?: string;
  message: string;
  className?: string;
}

export const SampleNotice: React.FC<SampleNoticeProps> = ({
  title = 'Proposal Sample Content',
  message,
  className = '',
}) => {
  return (
    <div
      className={`flex items-start gap-3 rounded-lg border border-[#303030] bg-[#171717] px-4 py-3 text-sm text-[#B8B8B8] ${className}`}
    >
      <Info className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" aria-hidden="true" />
      <p className="leading-relaxed">
        <span className="font-semibold uppercase tracking-wide text-[#FFFFFF]">{title}: </span>
        {message}
      </p>
    </div>
  );
};
