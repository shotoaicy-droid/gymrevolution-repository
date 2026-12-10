/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Film, ImageIcon } from 'lucide-react';
import { getMediaBlobFromIdb, parseVideoSource } from '../../lib/videoMedia';

export function useResolvedMediaUrl(rawUrl?: string): {
  resolvedUrl: string;
  resolving: boolean;
  missingLocal: boolean;
} {
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [resolving, setResolving] = useState<boolean>(false);
  const [missingLocal, setMissingLocal] = useState<boolean>(false);

  useEffect(() => {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) {
      setResolvedUrl('');
      setResolving(false);
      setMissingLocal(false);
      return;
    }

    if (!trimmed.startsWith('idb://')) {
      setResolvedUrl(trimmed);
      setResolving(false);
      setMissingLocal(false);
      return;
    }

    let active = true;
    let createdObjectUrl = '';
    setResolving(true);
    setMissingLocal(false);

    getMediaBlobFromIdb(trimmed)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setResolvedUrl('');
          setMissingLocal(true);
          setResolving(false);
          return;
        }
        createdObjectUrl = URL.createObjectURL(blob);
        setResolvedUrl(createdObjectUrl);
        setResolving(false);
      })
      .catch(() => {
        if (!active) return;
        setResolvedUrl('');
        setMissingLocal(true);
        setResolving(false);
      });

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [rawUrl]);

  return { resolvedUrl, resolving, missingLocal };
}

interface SmartVideoPlayerProps {
  src?: string;
  poster?: string;
  title?: string;
  autoPlay?: boolean;
  className?: string;
}

export const SmartVideoPlayer: React.FC<SmartVideoPlayerProps> = ({
  src,
  poster,
  title = 'Gym Revolution Video',
  autoPlay = false,
  className = 'aspect-video w-full',
}) => {
  const parsed = parseVideoSource(src);
  const { resolvedUrl, resolving, missingLocal } = useResolvedMediaUrl(
    parsed.kind === 'idb' ? parsed.originalUrl : undefined
  );
  const { resolvedUrl: resolvedPoster } = useResolvedMediaUrl(poster);

  if (parsed.kind === 'empty') {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#0B0B0B] border border-[#242424] rounded-xl text-center p-6 ${className}`}
      >
        <Film className="h-8 w-8 text-[#DC2626] mb-2" />
        <p className="text-xs text-[#8E8E8E]">No video attached yet.</p>
      </div>
    );
  }

  if (parsed.kind === 'youtube' || parsed.kind === 'vimeo' || parsed.kind === 'gdrive') {
    const iframeSrc =
      parsed.kind === 'youtube' && autoPlay
        ? `${parsed.embedUrl}${parsed.embedUrl?.includes('?') ? '&' : '?'}autoplay=1`
        : parsed.embedUrl;

    return (
      <div className={`relative bg-black overflow-hidden rounded-xl ${className}`}>
        <iframe
          src={iframeSrc}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    );
  }

  const videoSrc = parsed.kind === 'idb' ? resolvedUrl : parsed.originalUrl;

  if (resolving) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-black rounded-xl text-xs text-[#A1A1A1] gap-2 ${className}`}
      >
        <div className="h-6 w-6 rounded-full border-2 border-[#303030] border-t-[#E11D2E] animate-spin" />
        <span>Loading device video...</span>
      </div>
    );
  }

  if (missingLocal || !videoSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#0B0B0B] border border-[#242424] rounded-xl text-center p-6 ${className}`}
      >
        <Film className="h-8 w-8 text-[#E11D2E] mb-2" />
        <p className="text-xs font-semibold text-white">Local Device Video Not Available Here</p>
        <p className="text-[11px] text-[#8E8E8E] mt-1 max-w-sm">
          This clip was saved on another device browser cache. Upload while signed in or paste a YouTube / cloud video link for cross-device playback.
        </p>
      </div>
    );
  }

  return (
    <div className={`relative bg-black overflow-hidden rounded-xl ${className}`}>
      <video
        src={videoSrc}
        poster={resolvedPoster || undefined}
        controls
        playsInline
        autoPlay={autoPlay}
        className="w-full h-full object-contain"
      />
    </div>
  );
};

interface SmartMediaImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackVideoUrl?: string;
}

export const SmartMediaImage: React.FC<SmartMediaImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackVideoUrl,
}) => {
  const effectiveSrc = src || parseVideoSource(fallbackVideoUrl).thumbnailUrl || '';
  const { resolvedUrl, missingLocal } = useResolvedMediaUrl(effectiveSrc);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [effectiveSrc]);

  if (!resolvedUrl || missingLocal || errored) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#141414] text-[#4A4A4A]">
        <ImageIcon className="h-8 w-8" />
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      onError={() => setErrored(true)}
      className={className}
    />
  );
};
