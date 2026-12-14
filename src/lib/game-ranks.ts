export interface CharacterRankInfo {
  tierTitle: string;
  classTitle: string;
  fullTitle: string;
  crestEmoji: string;
  accentColor: string;
}

const LEVEL_TIERS: Array<{ minLevel: number; title: string; crest: string }> = [
  { minLevel: 200, title: "Grandmaster", crest: "🌌" },
  { minLevel: 150, title: "Mythic", crest: "🐉" },
  { minLevel: 100, title: "Centurion", crest: "🦅" },
  { minLevel: 75, title: "Vanguard", crest: "⚔️" },
  { minLevel: 50, title: "Pathfinder", crest: "🧭" },
  { minLevel: 25, title: "Steadfast", crest: "🛡️" },
  { minLevel: 10, title: "Iron", crest: "⚡" },
  { minLevel: 1, title: "Novice", crest: "🌱" },
];

const ATTRIBUTE_CLASSES: Record<string, { title: string; color: string }> = {
  mind: { title: "Arcanist", color: "#8b5cf6" },
  knowledge: { title: "Lorekeeper", color: "#0ea5e9" },
  strength: { title: "Titan", color: "#ef4444" },
  endurance: { title: "Strider", color: "#f59e0b" },
  creativity: { title: "Virtuoso", color: "#ec4899" },
  social: { title: "Envoy", color: "#10b981" },
  career: { title: "Artificer", color: "#6366f1" },
  discipline: { title: "Paladin", color: "#f97316" },
};

export function getCharacterRank(
  overallLevel: number,
  attributes: Array<{ systemKey: string; totalXp: number; levelResult: { level: number } }>
): CharacterRankInfo {
  const tier =
    LEVEL_TIERS.find((t) => overallLevel >= t.minLevel) ??
    LEVEL_TIERS[LEVEL_TIERS.length - 1];

  const sortedByXp = [...attributes]
    .filter((a) => a.totalXp > 0)
    .sort((a, b) => b.totalXp - a.totalXp);

  const dominant = sortedByXp[0];
  const classInfo = dominant
    ? ATTRIBUTE_CLASSES[dominant.systemKey] ?? { title: "Adventurer", color: "#7c3aed" }
    : { title: "Initiate", color: "#7c3aed" };

  return {
    tierTitle: tier.title,
    classTitle: classInfo.title,
    fullTitle: `${tier.title} ${classInfo.title}`,
    crestEmoji: tier.crest,
    accentColor: classInfo.color,
  };
}
