"use client";

import Image from "next/image";
import { clsx } from "clsx";

interface PlayerAvatarProps {
  avatarUrl?: string | null;
  name: string;
  fallbackEmoji?: string;
  size?: "sm" | "md" | "lg";
  accentColor?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: "w-9 h-9 rounded-xl", px: 36, text: "text-xs" },
  md: { box: "w-12 h-12 rounded-2xl", px: 48, text: "text-base" },
  lg: { box: "w-16 h-16 rounded-2xl", px: 64, text: "text-xl" },
} as const;

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "RP";
  const parts = cleaned.split(/[\s_]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function PlayerAvatar({
  avatarUrl,
  name,
  fallbackEmoji,
  size = "sm",
  accentColor,
  className,
}: PlayerAvatarProps) {
  const dims = SIZE_MAP[size];

  return (
    <div
      className={clsx(
        "relative overflow-hidden bg-rpg-bg/90 border-2 flex items-center justify-center shrink-0 select-none",
        dims.box,
        className
      )}
      style={{ borderColor: accentColor ?? "#2a2d3a" }}
    >
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt={`${name} avatar`}
          width={dims.px}
          height={dims.px}
          unoptimized
          className="w-full h-full object-cover"
        />
      ) : fallbackEmoji ? (
        <span className={dims.text === "text-xs" ? "text-base" : "text-2xl"}>
          {fallbackEmoji}
        </span>
      ) : (
        <span className={clsx("font-bold text-rpg-accent", dims.text)}>
          {getInitials(name)}
        </span>
      )}
    </div>
  );
}
