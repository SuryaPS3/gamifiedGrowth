/**
 * STARTER DATA CONSTANTS — Routine RPG
 *
 * Pure data constants (no DB client or CLI side-effects) so Server Actions
 * can safely import them at runtime.
 */

export const MILESTONE_BADGES = [
  { level: 10,  slug: "milestone-lvl-10",  name: "Novice Spark", icon: "⚡", description: "You've taken your first 10 steps. The journey begins." },
  { level: 20,  slug: "milestone-lvl-20",  name: "Iron Will",    icon: "🔩", description: "20 levels of consistent discipline. Iron is forged." },
  { level: 30,  slug: "milestone-lvl-30",  name: "Apprentice",   icon: "📚", description: "30 levels. You're learning what you're made of." },
  { level: 40,  slug: "milestone-lvl-40",  name: "Steadfast",    icon: "🛡️", description: "40 levels. The weak have quit; you remain." },
  { level: 50,  slug: "milestone-lvl-50",  name: "Habit Forged", icon: "⚔️", description: "50 levels. Habits are no longer effort — they're identity." },
  { level: 60,  slug: "milestone-lvl-60",  name: "Vanguard",     icon: "🏹", description: "60 levels. You lead by example without saying a word." },
  { level: 70,  slug: "milestone-lvl-70",  name: "Sentinel",     icon: "🗡️", description: "70 levels. You guard your standards without compromise." },
  { level: 80,  slug: "milestone-lvl-80",  name: "Champion",     icon: "🏆", description: "80 levels. Champions are made in the moments no one else sees." },
  { level: 90,  slug: "milestone-lvl-90",  name: "Paragon",      icon: "💎", description: "90 levels. A model of what discipline looks like." },
  { level: 100, slug: "milestone-lvl-100", name: "Centurion",    icon: "🦅", description: "100 levels — the Mastery Gate. You've crossed into legend." },
  { level: 110, slug: "milestone-lvl-110", name: "Elite",        icon: "🌟", description: "110 levels. The top 1% of the top 1%." },
  { level: 120, slug: "milestone-lvl-120", name: "Master",       icon: "🔮", description: "120 levels. Mastery is not perfection — it's relentlessness." },
  { level: 130, slug: "milestone-lvl-130", name: "Virtuoso",     icon: "🎭", description: "130 levels. Your craft speaks before you do." },
  { level: 140, slug: "milestone-lvl-140", name: "Sovereign",    icon: "👑", description: "140 levels. You answer to no one but your own standards." },
  { level: 150, slug: "milestone-lvl-150", name: "Ascendant",    icon: "🚀", description: "150 levels. You've ascended beyond what most believe possible." },
  { level: 160, slug: "milestone-lvl-160", name: "Eternal",      icon: "♾️", description: "160 levels. Your habits have become your legacy." },
  { level: 170, slug: "milestone-lvl-170", name: "Mythic",       icon: "🐉", description: "170 levels. You've become the stuff of legends." },
  { level: 180, slug: "milestone-lvl-180", name: "Transcendent", icon: "✨", description: "180 levels. You've transcended ordinary human limits." },
  { level: 190, slug: "milestone-lvl-190", name: "Demigod",      icon: "⚡", description: "190 levels. Almost there. The summit is within reach." },
  { level: 200, slug: "milestone-lvl-200", name: "Grandmaster",  icon: "🌌", description: "200 levels. You are the Grandmaster. There is no higher rank." },
];

/** Starter attributes seeded per user (using system_key so the lexicon works) */
export const STARTER_ATTRIBUTES = [
  { systemKey: "mind",       name: "Mind",       color: "#8b5cf6", icon: "brain",     dailyXpCap: 100, sortOrder: 0 },
  { systemKey: "knowledge",  name: "Knowledge",  color: "#0ea5e9", icon: "book-open", dailyXpCap: 100, sortOrder: 1 },
  { systemKey: "strength",   name: "Strength",   color: "#ef4444", icon: "dumbbell",  dailyXpCap: 100, sortOrder: 2 },
  { systemKey: "endurance",  name: "Endurance",  color: "#f59e0b", icon: "wind",      dailyXpCap: 100, sortOrder: 3 },
  { systemKey: "creativity", name: "Creativity", color: "#ec4899", icon: "music",     dailyXpCap: 100, sortOrder: 4 },
  { systemKey: "social",     name: "Social",     color: "#10b981", icon: "users",     dailyXpCap: 100, sortOrder: 5 },
  { systemKey: "career",     name: "Career",     color: "#6366f1", icon: "briefcase", dailyXpCap: 100, sortOrder: 6 },
  { systemKey: "discipline", name: "Discipline", color: "#f97316", icon: "shield",    dailyXpCap: 100, sortOrder: 7 },
];

/** Starter specializations — keyed by parent attribute system_key */
export const STARTER_SPECIALIZATIONS: Record<string, { systemKey: string; name: string; icon: string }[]> = {
  mind:       [{ systemKey: "chess",         name: "Chess",         icon: "crown" }],
  knowledge:  [
    { systemKey: "reading",   name: "Reading",   icon: "book" },
    { systemKey: "languages", name: "Languages", icon: "globe" },
  ],
  strength:   [{ systemKey: "gym",           name: "Gym",           icon: "dumbbell" }],
  endurance:  [{ systemKey: "running",       name: "Running",       icon: "activity" }],
  creativity: [
    { systemKey: "guitar",    name: "Guitar",    icon: "music" },
    { systemKey: "singing",   name: "Singing",   icon: "mic" },
  ],
  social:     [{ systemKey: "communication", name: "Communication", icon: "message-circle" }],
  career:     [
    { systemKey: "programming", name: "Programming", icon: "code" },
    { systemKey: "finance",     name: "Finance",     icon: "trending-up" },
  ],
  discipline: [],
};
