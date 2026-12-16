import React, { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { resolveWebsiteAssetUrl } from '../../lib/websiteAssets';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  priority?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
  priority = false,
}) => {
  const [hasError, setHasError] = useState(false);
  const resolvedSrc = resolveWebsiteAssetUrl(src);

  if (hasError || !resolvedSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#171717] via-[#090909] to-[#171717] text-[#B8B8B8] border border-[#303030] p-6 text-center ${className}`}
      >
        <Dumbbell className="w-7 h-7 text-[#E32636] mb-2" aria-hidden="true" />
        <span className="text-xs font-medium tracking-wide text-[#FFFFFF]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};
