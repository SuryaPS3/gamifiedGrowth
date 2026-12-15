"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Home, History, Crown, Trophy, Settings } from "lucide-react";
import { clsx } from "clsx";

const NAV_ITEMS = [
  { href: "/dashboard", icon: Home, label: "Home" },
  { href: "/history", icon: History, label: "History" },
  { href: "/leaderboard", icon: Crown, label: "Ranks" },
  { href: "/badges", icon: Trophy, label: "Badges" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 max-w-lg mx-auto tab-bar-safe z-30">
      <div className="bg-rpg-card/95 backdrop-blur-md border-t border-rpg-border flex items-center justify-around px-2 pt-2.5 pb-3.5 shadow-2xl shadow-black/60">
        {NAV_ITEMS.map(({ href, icon: Icon, label }) => {
          const isActive = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all",
                isActive
                  ? "text-rpg-accent bg-rpg-accent/15 border border-rpg-accent/30"
                  : "text-rpg-muted hover:text-rpg-text border border-transparent"
              )}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[11px] font-medium">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
