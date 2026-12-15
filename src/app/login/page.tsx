"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { loginAction } from "@/actions/auth.actions";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Zap } from "lucide-react";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_unconfigured:
    "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable it.",
  oauth_cancelled: "Google Sign-In was cancelled.",
  oauth_state: "Google Sign-In session expired. Please try again.",
  oauth_unverified: "Your Google account email must be verified to sign in.",
  oauth_conflict: "This email is already linked to a different Google account.",
  oauth_rate_limit: "Too many sign-in attempts. Please wait a few minutes.",
  oauth_failed: "Google Sign-In failed. Please try again.",
};

export default function LoginPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (code && OAUTH_ERROR_MESSAGES[code]) {
      setError(OAUTH_ERROR_MESSAGES[code]);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      const result = await loginAction({
        identifier: fd.get("identifier") as string,
        password: fd.get("password") as string,
      });
      if (result.success) {
        router.push("/dashboard");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-6 bg-rpg-bg">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-10 h-10 rounded-xl bg-rpg-accent flex items-center justify-center">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-rpg-text">Routine RPG</h1>
        </div>

        <div className="rpg-card p-6">
          <h2 className="text-xl font-semibold mb-1">Welcome back</h2>
          <p className="text-rpg-muted text-sm mb-6">Log in with your email or custom username.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm text-rpg-muted block mb-1">Email or Username</label>
              <input
                name="identifier"
                type="text"
                required
                autoComplete="username"
                className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-4 py-3
                           text-rpg-text placeholder:text-rpg-muted focus:outline-none
                           focus:border-rpg-accent transition-colors text-sm"
                placeholder="you@gmail.com or surya_rpg"
              />
            </div>

            <div>
              <label className="text-sm text-rpg-muted block mb-1">Password</label>
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-4 py-3
                           text-rpg-text placeholder:text-rpg-muted focus:outline-none
                           focus:border-rpg-accent transition-colors text-sm"
                placeholder="Your password"
              />
            </div>

            {error && (
              <div className="bg-rose-950/30 border border-rose-800 rounded-xl px-4 py-3 text-rose-400 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="rpg-btn-primary w-full disabled:opacity-60"
            >
              {isPending ? "Logging in..." : "Log in"}
            </button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-rpg-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-rpg-card px-2.5 text-rpg-muted">or</span>
            </div>
          </div>

          <GoogleSignInButton disabled={isPending} />

          <p className="text-center text-rpg-muted text-sm mt-4">
            New here?{" "}
            <a href="/register" className="text-rpg-accent hover:underline">
              Create an account
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
