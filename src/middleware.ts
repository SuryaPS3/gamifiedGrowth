/**
 * NEXT.JS MIDDLEWARE — Routine RPG
 *
 * IMPORTANT: This middleware does OPTIMISTIC cookie checking ONLY.
 * It does NOT verify the session against the DB — that happens in every
 * Server Action via requireUser() (fix S2 from v0.7 review).
 *
 * Middleware purpose: redirect users to /login if they have no session cookie,
 * preventing unnecessary RSC renders for unauthenticated requests.
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/api/health",
  "/api/auth/check-username",
  "/api/auth/google",
];
const SESSION_COOKIE = "rpg_session";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths and static assets
  if (
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  // Optimistic check: is session cookie present?
  const hasSession = request.cookies.has(SESSION_COOKIE);
  if (!hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
