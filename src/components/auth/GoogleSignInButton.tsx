"use client";

import { useState } from "react";

interface GoogleSignInButtonProps {
  label?: string;
  disabled?: boolean;
}

export function GoogleSignInButton({
  label = "Continue with Google",
  disabled = false,
}: GoogleSignInButtonProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);

  function handleClick() {
    if (disabled || isRedirecting) return;
    setIsRedirecting(true);
    const timezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    window.location.href = `/api/auth/google?tz=${encodeURIComponent(timezone)}`;
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isRedirecting}
      className="w-full flex items-center justify-center gap-2.5 bg-rpg-surface hover:bg-rpg-surface/80 border border-rpg-border rounded-xl px-4 py-3 text-sm font-medium text-rpg-text transition-colors disabled:opacity-60"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="w-4 h-4 shrink-0"
      >
        <path
          fill="#EA4335"
          d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-1.6H12z"
        />
        <path
          fill="#34A853"
          d="M2.6 12c0 5.2 4.2 9.4 9.4 9.4 4.1 0 7.1-1.8 8.6-5.2l-3.9-3c-.9 1.6-2.5 2.7-4.7 2.7-2.6 0-4.9-1.8-5.7-4.2l-3.7 2.8z"
        />
        <path
          fill="#FBBC05"
          d="M6.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3L2.6 6.9C1.8 8.4 1.4 10.2 1.4 12s.4 3.6 1.2 5.1l3.7-2.8z"
        />
        <path
          fill="#4285F4"
          d="M21 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.3-1 2.4-2.1 3.1l3.9 3c2.3-2.1 3.6-5.2 3.6-8.4z"
        />
      </svg>
      <span>{isRedirecting ? "Redirecting to Google..." : label}</span>
    </button>
  );
}
