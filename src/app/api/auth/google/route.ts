import { NextRequest, NextResponse } from "next/server";
import {
  buildGoogleAuthorizationUrl,
  generatePkcePair,
  GOOGLE_OAUTH_COOKIE,
  isGoogleOAuthConfigured,
  resolveGoogleRedirectUri,
  sanitizeNextPath,
  sanitizeTimezone,
  signOAuthCookiePayload,
} from "@/lib/google-oauth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const loginErrorUrl = (code: string) =>
    new URL(`/login?error=${encodeURIComponent(code)}`, request.nextUrl.origin);

  const ip = await getClientIp();
  const limit = await checkRateLimit(`oauth:start:${ip}`, 30, 900);
  if (!limit.allowed) {
    return NextResponse.redirect(loginErrorUrl("oauth_rate_limit"));
  }

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(loginErrorUrl("oauth_unconfigured"));
  }

  const timezone = sanitizeTimezone(request.nextUrl.searchParams.get("tz"));
  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get("next"));
  const redirectUri = resolveGoogleRedirectUri(request.nextUrl.origin);
  const { state, codeVerifier, codeChallenge } = generatePkcePair();

  const signedCookie = signOAuthCookiePayload({
    state,
    codeVerifier,
    timezone,
    nextPath,
  });

  const authUrl = buildGoogleAuthorizationUrl({
    redirectUri,
    state,
    codeChallenge,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(GOOGLE_OAUTH_COOKIE, signedCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 10,
    path: "/",
  });

  return response;
}
