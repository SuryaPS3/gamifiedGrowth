/**
 * SEED SCRIPT — Routine RPG
 *
 * Seeds global milestone badges (Levels 10–200). Idempotent (safe to re-run).
 * Run: npm run db:seed
 */

import "./load-env";
import { db } from "./client";
import { badges } from "./schema";
import { MILESTONE_BADGES } from "./starter-data";

async function seedBadges() {
  console.log("Seeding global milestone badges...");
  for (const badge of MILESTONE_BADGES) {
    await db
      .insert(badges)
      .values({
        slug: badge.slug,
        name: badge.name,
        description: badge.description,
        icon: badge.icon,
        badgeType: "milestone",
        triggerLevel: badge.level,
        isActive: true,
      })
      .onConflictDoNothing();
  }
  console.log(`✓ ${MILESTONE_BADGES.length} badges seeded`);
}

async function main() {
  await seedBadges();
  console.log("✓ Seed complete");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
