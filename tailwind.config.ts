import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Dark RPG Theme palette
        rpg: {
          bg: "#0a0b0f",
          surface: "#12141a",
          card: "#1a1d26",
          border: "#2a2d3a",
          accent: "#7c3aed",      // Purple - primary
          gold: "#f59e0b",        // Gold - XP / badges
          emerald: "#10b981",     // Green - positive XP
          rose: "#f43f5e",        // Red - debuffs
          sky: "#0ea5e9",         // Blue - info
          text: "#e2e8f0",
          muted: "#64748b",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      animation: {
        "xp-pulse": "xp-pulse 0.6s ease-out",
        "badge-pop": "badge-pop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)",
        "level-up": "level-up 0.8s ease-out",
      },
      keyframes: {
        "xp-pulse": {
          "0%": { transform: "scale(1)", opacity: "1" },
          "50%": { transform: "scale(1.05)", opacity: "0.8" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "badge-pop": {
          "0%": { transform: "scale(0)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "level-up": {
          "0%": { transform: "translateY(0)", opacity: "1" },
          "50%": { transform: "translateY(-20px)", opacity: "0.8" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
