/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { Download, Eye, FileText, Image as ImageIcon, Loader2, Paperclip, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { openOperationalAttachmentClient } from '../../lib/operationsHubService';
import { OperationalAttachmentRef } from '../../types/platform';

interface OperationalAttachmentBarProps {
  attachments: OperationalAttachmentRef[];
  editable?: boolean;
  maxFiles?: number;
  label?: string;
  onUploadFile?: (
    file: File
  ) => Promise<{ success: boolean; attachment?: OperationalAttachmentRef; error?: string }>;
  onChangeAttachments?: (next: OperationalAttachmentRef[]) => void;
  onError?: (msg: string) => void;
}

export const OperationalAttachmentBar: React.FC<OperationalAttachmentBarProps> = ({
  attachments,
  editable = false,
  maxFiles = 5,
  label = 'Attachments',
  onUploadFile,
  onChangeAttachments,
  onError,
}) => {
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    title: string;
    mimeType: string;
    blobUrl: string;
  } | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadFile || !onChangeAttachments) return;
    if (attachments.length >= maxFiles) {
      onError?.(`Maximum ${maxFiles} attachments allowed.`);
      return;
    }
    setUploading(true);
    try {
      const res = await onUploadFile(file);
      if (!res.success || !res.attachment) {
        onError?.(res.error || 'Could not upload file.');
        return;
      }
      onChangeAttachments([...attachments, res.attachment]);
    } catch (err: any) {
      onError?.(err?.message || 'Attachment upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenAttachment = async (att: OperationalAttachmentRef) => {
    setOpeningId(att.attachmentId);
    try {
      const res = await openOperationalAttachmentClient({ user, attachment: att });
      if (!res.success || !res.blobUrl) {
        onError?.(res.error || 'Unable to load attachment.');
        return;
      }
      if (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf') {
        setPreviewModal({
          title: att.fileName,
          mimeType: att.mimeType,
          blobUrl: res.blobUrl,
        });
      } else {
        const a = document.createElement('a');
        a.href = res.blobUrl;
        a.download = att.fileName || 'attachment';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } finally {
      setOpeningId(null);
    }
  };

  const closePreview = () => {
    if (previewModal?.blobUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(previewModal.blobUrl);
    }
    setPreviewModal(null);
  };

  return (
    <div className="space-y-2">
      {(editable || attachments.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3] flex items-center gap-1.5">
            <Paperclip className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>
              {label} ({attachments.length})
            </span>
          </span>
          {editable && onUploadFile && onChangeAttachments && attachments.length < maxFiles && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#303030] bg-[#101010] px-3 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#DC2626] cursor-pointer disabled:opacity-50"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-[#EF4444]" />}
                <span>{uploading ? 'Uploading...' : 'Attach File / Image'}</span>
              </button>
            </>
          )}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att) => {
            const isImage = att.mimeType.startsWith('image/');
            const kb = Math.max(1, Math.round((att.sizeBytes || 1024) / 1024));
            return (
              <div
                key={att.attachmentId}
                className="flex items-center gap-2 rounded-lg border border-[#303030] bg-[#101010] px-2.5 py-1.5 text-xs"
              >
                {isImage ? (
                  <ImageIcon className="h-3.5 w-3.5 text-[#60A5FA] shrink-0" />
                ) : (
                  <FileText className="h-3.5 w-3.5 text-[#FBBF24] shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => handleOpenAttachment(att)}
                  className="text-left text-[#E5E5E5] hover:text-white hover:underline truncate max-w-[170px] cursor-pointer"
                  title={`Open ${att.fileName} (${kb} KB)`}
                >
                  {att.fileName}
                </button>
                <span className="text-[10px] text-[#737373] tabular-nums shrink-0">{kb}KB</span>
                <button
                  type="button"
                  onClick={() => handleOpenAttachment(att)}
                  disabled={openingId === att.attachmentId}
                  aria-label={`View ${att.fileName}`}
                  className="p-1 text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  {openingId === att.attachmentId ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : isImage ? (
                    <Eye className="h-3 w-3" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                </button>
                {editable && onChangeAttachments && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAttachments(
                        attachments.filter((item) => item.attachmentId !== att.attachmentId)
                      )
                    }
                    aria-label={`Remove ${att.fileName}`}
                    className="p-1 text-[#A3A3A3] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={closePreview}
        >
          <div
            className="relative max-w-3xl w-full rounded-xl border border-[#303030] bg-[#141414] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#303030] flex items-center justify-between gap-2 bg-[#101010]">
              <span className="text-xs font-bold uppercase tracking-wider text-white truncate">
                {previewModal.title}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewModal.blobUrl}
                  download={previewModal.title}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[#303030] px-2.5 text-[11px] font-semibold text-[#D4D4D4] hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Close preview"
                  className="p-1.5 text-[#A3A3A3] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-4 max-h-[75vh] overflow-auto flex items-center justify-center bg-[#0A0A0A]">
              {previewModal.mimeType.startsWith('image/') ? (
                <img
                  src={previewModal.blobUrl}
                  alt={previewModal.title}
                  className="max-h-[68vh] w-auto rounded object-contain"
                />
              ) : (
                <iframe
                  src={previewModal.blobUrl}
                  title={previewModal.title}
                  className="w-full h-[68vh] rounded border border-[#303030]"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
