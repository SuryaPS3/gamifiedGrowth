import { existsSync } from "fs";
import { resolve } from "path";

/**
 * Loads `.env.local` for CLI tools (`drizzle-kit`, `tsx`) that do not
 * automatically read Next.js's `.env.local`. Safe no-op in production/Vercel
 * where `.env.local` does not exist and env vars are already injected.
 */
const envLocalPath = resolve(process.cwd(), ".env.local");
if (existsSync(envLocalPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envLocalPath);
}
