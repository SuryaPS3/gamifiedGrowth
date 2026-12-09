"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

export type UsernameStatus = "idle" | "checking" | "available" | "taken" | "invalid";

interface UsernameInputProps {
  value: string;
  onChange: (value: string) => void;
  onStatusChange?: (status: UsernameStatus) => void;
  currentUsername?: string | null;
  placeholder?: string;
  required?: boolean;
}

export function UsernameInput({
  value,
  onChange,
  onStatusChange,
  currentUsername = null,
  placeholder = "e.g. surya_rpg",
  required = false,
}: UsernameInputProps) {
  const [status, setStatus] = useState<UsernameStatus>("idle");
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      setStatus("idle");
      setMessage("");
      onStatusChange?.("idle");
      return;
    }

    if (
      currentUsername &&
      trimmed.toLowerCase() === currentUsername.toLowerCase()
    ) {
      setStatus("available");
      setMessage("Your current username");
      onStatusChange?.("available");
      return;
    }

    const controller = new AbortController();
    setStatus("checking");
    setMessage("Checking availability...");
    onStatusChange?.("checking");

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/check-username?username=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        const data = (await res.json()) as {
          valid: boolean;
          available: boolean;
          reason?: string;
        };

        if (!data.valid) {
          setStatus("invalid");
          setMessage(data.reason ?? "Invalid username");
          onStatusChange?.("invalid");
        } else if (data.available) {
          setStatus("available");
          setMessage("Username is available");
          onStatusChange?.("available");
        } else {
          setStatus("taken");
          setMessage("That username is already taken");
          onStatusChange?.("taken");
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setStatus("idle");
        setMessage("");
        onStatusChange?.("idle");
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, currentUsername, onStatusChange]);

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          name="username"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          minLength={3}
          maxLength={24}
          autoComplete="username"
          placeholder={placeholder}
          className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-4 py-3 pr-10
                     text-rpg-text placeholder:text-rpg-muted focus:outline-none
                     focus:border-rpg-accent transition-colors text-sm"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          {status === "checking" && (
            <Loader2 className="w-4 h-4 text-rpg-muted animate-spin" />
          )}
          {status === "available" && (
            <CheckCircle2 className="w-4 h-4 text-rpg-emerald" />
          )}
          {(status === "taken" || status === "invalid") && (
            <XCircle className="w-4 h-4 text-rpg-rose" />
          )}
        </div>
      </div>

      {message && (
        <p
          className={
            status === "available"
              ? "text-xs text-rpg-emerald"
              : status === "taken" || status === "invalid"
              ? "text-xs text-rpg-rose"
              : "text-xs text-rpg-muted"
          }
        >
          {message}
        </p>
      )}
    </div>
  );
}
