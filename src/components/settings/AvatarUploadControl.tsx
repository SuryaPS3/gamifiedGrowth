"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateAvatarAction } from "@/actions/auth.actions";
import { processDesktopAvatarFile } from "@/lib/avatar-client";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { Camera, Trash2, Upload } from "lucide-react";

interface AvatarUploadControlProps {
  currentAvatarUrl: string | null;
  displayName: string;
  fallbackEmoji?: string;
  onSaved?: (nextUrl: string | null) => void;
}

export function AvatarUploadControl({
  currentAvatarUrl,
  displayName,
  fallbackEmoji,
  onSaved,
}: AvatarUploadControlProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentAvatarUrl);
  const [isPending, startTransition] = useTransition();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const compressedDataUrl = await processDesktopAvatarFile(file);
      setPreviewUrl(compressedDataUrl);
      startTransition(async () => {
        const res = await updateAvatarAction({ avatarUrl: compressedDataUrl });
        if (res.success) {
          toast.success("Profile photo updated!");
          onSaved?.(compressedDataUrl);
          router.refresh();
        } else {
          setPreviewUrl(currentAvatarUrl);
          toast.error(res.error);
        }
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not process selected photo."
      );
    }
  }

  function handleRemove() {
    startTransition(async () => {
      const res = await updateAvatarAction({ avatarUrl: null });
      if (res.success) {
        setPreviewUrl(null);
        toast.success("Profile photo removed.");
        onSaved?.(null);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <PlayerAvatar
          avatarUrl={previewUrl}
          name={displayName}
          fallbackEmoji={fallbackEmoji}
          size="lg"
          accentColor="#7c3aed"
        />
        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-rpg-accent text-white flex items-center justify-center border-2 border-rpg-card">
          <Camera className="w-3 h-3" />
        </span>
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => inputRef.current?.click()}
            className="rpg-btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {isPending
                ? "Uploading..."
                : previewUrl
                ? "Change Photo"
                : "Upload Desktop Photo"}
            </span>
          </button>

          {previewUrl && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleRemove}
              className="rpg-btn-ghost px-3 py-2 text-xs text-rpg-rose hover:border-rpg-rose flex items-center gap-1 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-rpg-muted">
          Auto-cropped &amp; optimized from your computer or phone. Shown on your HUD and Leaderboard.
        </p>
      </div>
    </div>
  );
}
