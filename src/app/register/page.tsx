"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { registerAction } from "@/actions/auth.actions";
import type { RegisterInput } from "@/lib/validators";
import { UsernameInput, type UsernameStatus } from "@/components/ui/UsernameInput";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Zap } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (usernameStatus === "taken" || usernameStatus === "invalid") {
      setError("Please pick an available, valid username.");
      return;
    }

    const fd = new FormData(e.currentTarget);
    const input: RegisterInput = {
      email: fd.get("email") as string,
      username,
      password: fd.get("password") as string,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    startTransition(async () => {
      const result = await registerAction(input);
      if (result.success) {
        toast.success("Account created! Welcome to your RPG journey 🎮");
        router.push("/dashboard");
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-6 bg-rpg-bg">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-10 h-10 rounded-xl bg-rpg-accent flex items-center justify-center">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-rpg-text">Routine RPG</h1>
        </div>

        <div className="rpg-card p-6">
          <h2 className="text-xl font-semibold mb-1">Create account</h2>
          <p className="text-rpg-muted text-sm mb-6">Start your Level 1 journey today.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm text-rpg-muted block mb-1">Custom Username</label>
              <UsernameInput
                value={username}
                onChange={setUsername}
                onStatusChange={setUsernameStatus}
                required
                placeholder="e.g. surya_rpg"
              />
              <p className="text-[11px] text-rpg-muted mt-1">
                3–24 characters (letters, numbers, underscores). You can sign in with this too.
              </p>
            </div>

            <div>
              <label className="text-sm text-rpg-muted block mb-1">Email (Gmail)</label>
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-4 py-3
                           text-rpg-text placeholder:text-rpg-muted focus:outline-none
                           focus:border-rpg-accent transition-colors text-sm"
                placeholder="you@gmail.com"
              />
            </div>

            <div>
              <label className="text-sm text-rpg-muted block mb-1">Password</label>
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-4 py-3
                           text-rpg-text placeholder:text-rpg-muted focus:outline-none
                           focus:border-rpg-accent transition-colors text-sm"
                placeholder="Min 8 characters"
              />
            </div>

            {error && (
              <div className="bg-rose-950/30 border border-rose-800 rounded-xl px-4 py-3 text-rose-400 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={
                isPending ||
                usernameStatus === "taken" ||
                usernameStatus === "invalid"
              }
              className="rpg-btn-primary w-full disabled:opacity-60"
            >
              {isPending ? "Creating account..." : "Begin your journey ⚡"}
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

          <GoogleSignInButton label="Sign up with Google" disabled={isPending} />

          <p className="text-center text-rpg-muted text-sm mt-4">
            Already have an account?{" "}
            <a href="/login" className="text-rpg-accent hover:underline">
              Log in
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
