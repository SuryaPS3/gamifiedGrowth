/**
 * GENERATE VAPID KEYS — Routine RPG
 *
 * Generates a public/private VAPID keypair for Web Push notifications.
 * Run once: npm run generate:vapid
 * Then copy the output into .env.local and Vercel Environment Variables.
 */

import { generateVAPIDKeys } from "web-push";

const keys = generateVAPIDKeys();

console.log("\n=== Routine RPG Web Push VAPID Keys ===");
console.log("Add these to .env.local and Vercel Environment Variables:\n");
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log("VAPID_SUBJECT=mailto:your-email@example.com");
console.log("CRON_SECRET=<run: openssl rand -hex 24>\n");
