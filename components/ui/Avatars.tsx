"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useState } from "react";
import { cn } from "@/lib/utils/format";

type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: "h-6 w-6 text-[9px]",
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-xs",
  lg: "h-14 w-14 text-sm",
  xl: "h-20 w-20 text-lg",
};

const PALETTE = [
  "bg-indigo-500",
  "bg-violet-500",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-teal-500",
  "bg-fuchsia-500",
  "bg-cyan-600",
  "bg-orange-500",
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getInitials(name?: string | null, fallback = "?"): string {
  const clean = (name || "").replace(/[^\p{L}\p{N}\s@._-]/gu, " ").trim();
  if (!clean) return fallback;
  const base = clean.includes("@") && !clean.includes(" ") ? clean.split("@")[0] : clean;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function colorFor(seed?: string | null): string {
  return PALETTE[hashString(seed || "x") % PALETTE.length];
}

function useImageOk(src?: string | null) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ok = Boolean(src) && failedSrc !== src;
  return { ok, onError: () => setFailedSrc(src || null) };
}

interface BaseAvatarProps {
  src?: string | null;
  name?: string | null;
  size?: AvatarSize;
  className?: string;
  title?: string;
}

function BaseAvatar({
  src,
  name,
  size = "md",
  className,
  title,
  shape,
  fallbackText,
}: BaseAvatarProps & { shape: "circle" | "rounded"; fallbackText: string }) {
  const { ok, onError } = useImageOk(src);
  const shapeClass = shape === "circle" ? "rounded-full" : "rounded-xl";

  return (
    <span
      title={title ?? name ?? undefined}
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden font-bold text-white ring-1 ring-black/5 dark:ring-white/10",
        SIZE_CLASSES[size],
        shapeClass,
        ok ? "bg-white dark:bg-slate-800" : colorFor(name),
        className,
      )}
    >
      {ok ? (
        <img
          src={src!}
          alt={name ? `${name}` : ""}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={onError}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className="leading-none tracking-wide">
          {fallbackText}
        </span>
      )}
    </span>
  );
}

/** School logo with initials fallback (rounded square). */
export function SchoolLogo({
  logoUrl,
  name,
  size = "md",
  className,
}: {
  logoUrl?: string | null;
  name?: string | null;
  size?: AvatarSize;
  className?: string;
}) {
  return (
    <BaseAvatar
      src={logoUrl}
      name={name}
      size={size}
      className={className}
      shape="rounded"
      fallbackText={getInitials(name, "SC")}
    />
  );
}

/** User profile photo with initials fallback (circle). */
export function UserAvatar({
  avatarUrl,
  name,
  email,
  size = "md",
  className,
}: {
  avatarUrl?: string | null;
  name?: string | null;
  email?: string | null;
  size?: AvatarSize;
  className?: string;
}) {
  const label = name || email || null;
  return (
    <BaseAvatar
      src={avatarUrl}
      name={label}
      size={size}
      className={className}
      shape="circle"
      fallbackText={getInitials(label, "U")}
    />
  );
}
