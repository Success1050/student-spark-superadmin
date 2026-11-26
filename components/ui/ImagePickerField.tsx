"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils/format";
import { IMAGE_ACCEPT_ATTR, validateImageFile } from "@/lib/utils/image-upload";
import { getInitials } from "./Avatars";

/**
 * Local (not yet uploaded) image picker with live preview + remove.
 * The parent receives the picked File (or null) and uploads it when it wants.
 */
export function ImagePickerField({
  label,
  helpText,
  file,
  onChange,
  shape = "rounded",
  nameForInitials,
  disabled,
}: {
  label: string;
  helpText?: string;
  file: File | null;
  onChange: (file: File | null) => void;
  shape?: "rounded" | "circle";
  nameForInitials?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Object URL is created in the event handler (not during render / in an effect)
  // and only shown while it still belongs to the currently selected file.
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const previewUrl = file && preview?.file === file ? preview.url : null;

  const replacePreview = (next: { file: File; url: string } | null) => {
    setPreview((prev) => {
      if (prev && prev.url !== next?.url) URL.revokeObjectURL(prev.url);
      return next;
    });
  };

  const handlePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    e.target.value = "";
    if (!picked) return;
    const err = validateImageFile(picked);
    if (err) {
      toast.error(err);
      return;
    }
    replacePreview({ file: picked, url: URL.createObjectURL(picked) });
    onChange(picked);
  };

  const shapeClass = shape === "circle" ? "rounded-full" : "rounded-2xl";

  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 p-3">
      <div
        className={cn(
          "flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-400",
          shapeClass,
        )}
      >
        {previewUrl ? (
          <img src={previewUrl} alt={`${label} preview`} className="h-full w-full object-cover" />
        ) : nameForInitials?.trim() ? (
          <span className="text-sm font-bold text-slate-400">{getInitials(nameForInitials)}</span>
        ) : (
          <ImagePlus className="h-6 w-6" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
          {label} <span className="font-normal text-slate-400">(optional)</span>
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 break-words">
          {file ? file.name : helpText || "JPEG, PNG or WEBP · max 5 MB"}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {file ? "Change" : "Choose image"}
          </button>
          {file && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                replacePreview(null);
                onChange(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT_ATTR}
        className="hidden"
        onChange={handlePick}
      />
    </div>
  );
}

/**
 * Immediate-upload image editor for an existing entity (school logo / user photo).
 * Shows the current image (via `preview` slot), with Change and Remove actions.
 */
export function ImageEditControls({
  hasImage,
  onUpload,
  onRemove,
  changeLabel = "Change",
  uploadLabel = "Upload",
  compact,
}: {
  hasImage: boolean;
  onUpload: (file: File) => Promise<void>;
  onRemove: () => Promise<void>;
  changeLabel?: string;
  uploadLabel?: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | "upload" | "remove">(null);

  const handlePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    e.target.value = "";
    if (!picked) return;
    const err = validateImageFile(picked);
    if (err) {
      toast.error(err);
      return;
    }
    setBusy("upload");
    try {
      await onUpload(picked);
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async () => {
    setBusy("remove");
    try {
      await onRemove();
    } finally {
      setBusy(null);
    }
  };

  const btn =
    "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold disabled:opacity-50 transition-colors";

  return (
    <div className={cn("flex flex-wrap gap-1.5", compact && "gap-1")}>
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => inputRef.current?.click()}
        className={cn(
          btn,
          "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800",
        )}
      >
        {busy === "upload" ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Upload className="h-3 w-3" />
        )}
        {hasImage ? changeLabel : uploadLabel}
      </button>
      {hasImage && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleRemove}
          className={cn(
            btn,
            "border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30",
          )}
        >
          {busy === "remove" ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Trash2 className="h-3 w-3" />
          )}
          Remove
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT_ATTR}
        className="hidden"
        onChange={handlePick}
      />
    </div>
  );
}
