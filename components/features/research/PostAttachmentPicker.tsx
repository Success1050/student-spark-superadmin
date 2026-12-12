"use client";

import { openAttachment } from "@/lib/utils/open-attachment";
import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, ImageIcon, Loader2, Paperclip, X } from "lucide-react";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";

export interface PostFiles {
  imageUrl?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv";
const MAX_MB = 15;

/**
 * Attach a picture and/or a document to a post. Pictures show at the top of the post;
 * documents show as a button people tap to open or download.
 */
export function PostAttachmentPicker({
  value,
  onChange,
  compact = false,
}: {
  value: PostFiles;
  onChange: (next: PostFiles) => void;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`That file is too big. The limit is ${MAX_MB} MB.`);
      return;
    }
    setUploading(true);
    try {
      const res = await commsApi.uploadOpportunityFile(file);
      if (res.kind === "IMAGE") {
        onChange({ ...value, imageUrl: res.url });
        toast.success("Picture added.");
      } else {
        onChange({ ...value, attachmentUrl: res.url, attachmentName: res.name });
        toast.success("Document attached.");
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={`space-y-2 ${compact ? "text-[11px]" : "text-xs"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 px-2.5 py-1.5 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
          {uploading ? "Uploading..." : "Attach image or document"}
        </button>
        <span className="text-[11px] text-slate-400">PNG, JPG, PDF, Word, PowerPoint, Excel · max {MAX_MB} MB</span>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </div>

      {(value.imageUrl || value.attachmentUrl) && (
        <div className="flex flex-wrap gap-2">
          {value.imageUrl && (
            <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 p-1 pr-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.imageUrl} alt="" className="h-9 w-9 rounded object-cover" />
              <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold">Picture</span>
              <button
                type="button"
                aria-label="Remove picture"
                onClick={() => onChange({ ...value, imageUrl: "" })}
                className="rounded p-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
          {value.attachmentUrl && (
            <span className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5">
              <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
              <button
                type="button"
                onClick={() => void openAttachment(value.attachmentUrl || "", value.attachmentName)}
                className="truncate font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                {value.attachmentName || "Document"}
              </button>
              <button
                type="button"
                aria-label="Remove document"
                onClick={() => onChange({ ...value, attachmentUrl: "", attachmentName: "" })}
                className="rounded p-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
