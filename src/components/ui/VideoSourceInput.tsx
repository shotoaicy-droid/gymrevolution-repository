/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Trash2,
  UploadCloud,
  Video,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  formatFileSize,
  getLocalUploadedVideosIndex,
  LocalVideoIndexEntry,
  parseVideoSource,
  uploadImageFromDevice,
  uploadVideoFromDevice,
} from '../../lib/videoMedia';
import { SmartMediaImage, SmartVideoPlayer } from './SmartVideoPlayer';

interface VideoSourceInputProps {
  value: string;
  onChange: (nextUrl: string) => void;
  onSuggestThumbnail?: (thumbnailUrl: string) => void;
  compact?: boolean;
  label?: string;
}

export const VideoSourceInput: React.FC<VideoSourceInputProps> = ({
  value,
  onChange,
  onSuggestThumbnail,
  compact = false,
  label = 'Video Source (Gallery, Camera, YouTube, or Link)',
}) => {
  const parsed = parseVideoSource(value);
  const [mode, setMode] = useState<'device' | 'link'>(() =>
    value && parsed.kind !== 'idb' ? 'link' : 'device'
  );
  const [uploading, setUploading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stageText, setStageText] = useState('');
  const [uploadNote, setUploadNote] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [recentVideos, setRecentVideos] = useState<LocalVideoIndexEntry[]>(
    getLocalUploadedVideosIndex
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const handleVideoFile = async (file?: File | null) => {
    if (!file) return;
    setUploadError('');
    setUploadNote('');
    setUploading(true);
    setProgressPct(5);
    setStageText(`Preparing ${file.name}...`);

    try {
      const result = await uploadVideoFromDevice(file, {
        onProgress: setProgressPct,
        onStage: setStageText,
      });
      onChange(result.mediaUrl);
      if (result.thumbnailUrl && onSuggestThumbnail) {
        onSuggestThumbnail(result.thumbnailUrl);
      }
      setRecentVideos(getLocalUploadedVideosIndex());
      setUploadNote(
        result.source === 'cloud'
          ? `Uploaded "${result.fileName}" (${formatFileSize(result.sizeBytes)}) to Cloud Storage.`
          : `Saved "${result.fileName}" (${formatFileSize(result.sizeBytes)}) directly from your device.`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process selected video.');
    } finally {
      setUploading(false);
      setStageText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleLinkInput = (nextVal: string) => {
    setUploadError('');
    setUploadNote('');
    onChange(nextVal);
    const info = parseVideoSource(nextVal);
    if (info.thumbnailUrl && onSuggestThumbnail) {
      onSuggestThumbnail(info.thumbnailUrl);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[#262626] bg-[#0E0E0E] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block font-semibold uppercase tracking-wider text-[#D4D4D4] text-[11px]">
          {label}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setUploadNote('');
              setUploadError('');
            }}
            className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#FCA5A5] hover:text-white cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            <span>Remove Video</span>
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMode('device')}
          className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
            mode === 'device'
              ? 'border-[#E11D2E] bg-[#1E0C0E] text-white'
              : 'border-[#262626] bg-[#141414] text-[#9E9E9E] hover:text-white'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5 text-[#EF3340]" />
          <span>Gallery / Device</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('link')}
          className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
            mode === 'link'
              ? 'border-[#E11D2E] bg-[#1E0C0E] text-white'
              : 'border-[#262626] bg-[#141414] text-[#9E9E9E] hover:text-white'
          }`}
        >
          <Youtube className="h-3.5 w-3.5 text-[#EF3340]" />
          <span>YouTube / Web Link</span>
        </button>
      </div>

      {mode === 'device' ? (
        <div className="space-y-2.5">
          {/* Hidden native inputs for Gallery/Files and Camera */}
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.mov,.webm,.m4v,.mkv,.avi"
            onChange={(e) => void handleVideoFile(e.target.files?.[0])}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="video/*"
            capture="environment"
            onChange={(e) => void handleVideoFile(e.target.files?.[0])}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void handleVideoFile(dropped);
            }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
              dragOver
                ? 'border-[#E11D2E] bg-[#1E0C0E]'
                : 'border-[#2B2B2B] bg-[#121212] hover:border-[#3D3D3D]'
            }`}
          >
            <UploadCloud className="mx-auto h-6 w-6 text-[#EF3340] mb-1.5" />
            <p className="text-xs font-semibold text-white">
              {compact ? 'Upload video from phone or computer' : 'Drop a video file here, or select from your device'}
            </p>
            <p className="text-[10px] text-[#8E8E8E] mt-0.5">
              MP4, MOV, WebM, M4V supported (up to 150 MB)
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D2E] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#B91C2B] cursor-pointer disabled:opacity-50"
              >
                <Video className="h-3.5 w-3.5" />
                <span>Choose from Gallery / Files</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303030] bg-[#181818] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D4] hover:text-white hover:border-[#E11D2E] cursor-pointer disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5 text-[#EF3340]" />
                <span>Record Video</span>
              </button>
            </div>
          </div>

          {uploading && (
            <div className="space-y-1.5 rounded-lg border border-[#262626] bg-[#141414] p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#D4D4D4]">{stageText || 'Uploading video...'}</span>
                <span className="font-mono font-bold text-[#EF3340] tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#242424] overflow-hidden">
                <div
                  className="h-full bg-[#E11D2E] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {!compact && recentVideos.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
                Previously Uploaded Clips ({recentVideos.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {recentVideos.slice(0, 4).map((rv) => (
                  <button
                    key={rv.mediaUrl}
                    type="button"
                    onClick={() => {
                      onChange(rv.mediaUrl);
                      if (rv.thumbnailUrl && onSuggestThumbnail) {
                        onSuggestThumbnail(rv.thumbnailUrl);
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                      value === rv.mediaUrl
                        ? 'border-[#E11D2E] bg-[#1E0C0E] text-white'
                        : 'border-[#262626] bg-[#151515] text-[#B8B8B8] hover:text-white'
                    }`}
                  >
                    {rv.fileName.length > 22 ? `${rv.fileName.slice(0, 20)}…` : rv.fileName} (
                    {formatFileSize(rv.sizeBytes)})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7A7A7A]" />
            <input
              type="text"
              value={value}
              onChange={(e) => handleLinkInput(e.target.value)}
              placeholder="Paste YouTube, YouTube Shorts, Vimeo, Google Drive, or .mp4 URL..."
              className="w-full h-10 rounded-lg border border-[#262626] bg-[#141414] pl-9 pr-3 text-xs text-white focus:border-[#E11D2E] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#8E8E8E]">
            <span>Supports youtube.com, youtu.be, Shorts, Vimeo, Google Drive &amp; direct MP4</span>
            {parsed.kind !== 'empty' && (
              <span className="rounded border border-[#2D2D2D] bg-[#171717] px-2 py-0.5 font-bold uppercase text-[#6EE7B7]">
                Detected: {parsed.label}
              </span>
            )}
          </div>
        </div>
      )}

      {uploadNote && (
        <p className="flex items-center gap-1.5 text-[11px] text-[#6EE7B7]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{uploadNote}</span>
        </p>
      )}

      {uploadError && (
        <p role="alert" className="text-[11px] text-[#FCA5A5]">
          {uploadError}
        </p>
      )}

      {/* Live Inline Preview */}
      {value && !compact && (
        <div className="pt-1 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E8E]">
            Live Preview ({parsed.label})
          </p>
          <SmartVideoPlayer src={value} className="aspect-video w-full max-h-56" />
        </div>
      )}
    </div>
  );
};

interface ImageSourceInputProps {
  value: string;
  onChange: (nextUrl: string) => void;
  label?: string;
}

export const ImageSourceInput: React.FC<ImageSourceInputProps> = ({
  value,
  onChange,
  label = 'Cover / Gallery Image',
}) => {
  const { user, isVerifiedUser, isDemoOverride } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageFile = async (file?: File | null) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const localPreviewOnly = isDemoOverride || !user || !isVerifiedUser;
      const res = await uploadImageFromDevice(file, { localPreviewOnly });
      onChange(res.mediaUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block font-semibold uppercase text-[#B8B8B8] text-[11px]">
          {label}
        </label>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleImageFile(e.target.files?.[0])}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded border border-[#2D2D2D] bg-[#171717] px-2.5 py-1 text-[10px] font-bold uppercase text-white hover:border-[#E11D2E] cursor-pointer disabled:opacity-50"
        >
          <ImageIcon className="h-3 w-3 text-[#EF3340]" />
          <span>{uploading ? 'Uploading...' : 'Pick from Gallery'}</span>
        </button>
      </div>

      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Upload from gallery above or paste https://... image URL"
        className="w-full h-10 rounded-lg border border-[#262626] bg-[#0B0B0B] px-3 text-xs text-white"
      />

      {error && <p className="text-[11px] text-[#FCA5A5]">{error}</p>}

      {value && (
        <div className="flex items-center gap-3 rounded-lg border border-[#202020] bg-[#0B0B0B] p-2">
          <div className="h-12 w-20 rounded overflow-hidden bg-[#141414] shrink-0">
            <SmartMediaImage src={value} alt="Selected preview" />
          </div>
          <span className="text-[10px] text-[#8E8E8E] truncate flex-1">
            {value.startsWith('idb://') ? 'Device gallery image attached' : value}
          </span>
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[10px] font-semibold uppercase text-[#FCA5A5] hover:text-white cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
};
