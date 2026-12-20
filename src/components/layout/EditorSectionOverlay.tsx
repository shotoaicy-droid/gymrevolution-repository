import React from 'react';
import { Pencil } from 'lucide-react';

interface EditorSectionOverlayProps {
  editorMode?: boolean;
  label: string;
  actionLabel?: string;
  onEdit?: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export const EditorSectionOverlay: React.FC<EditorSectionOverlayProps> = ({
  editorMode = false,
  label,
  actionLabel = 'Edit Section',
  onEdit,
  secondaryAction,
}) => {
  if (!editorMode) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DC2626]/45 bg-[#120A0C]/90 px-3.5 py-2 shadow-lg">
      <span className="text-[11px] font-bold uppercase tracking-wider text-white">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {secondaryAction && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              secondaryAction.onClick();
            }}
            className="rounded-lg border border-[#2E2E36] bg-[#18181D] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#E5E5E5] hover:border-white hover:text-white cursor-pointer"
          >
            {secondaryAction.label}
          </button>
        )}
        {onEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            <span>{actionLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
