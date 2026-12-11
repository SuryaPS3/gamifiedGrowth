import { NextRequest, NextResponse } from "next/server";
import {
  constantTimeEquals,
  exchangeGoogleCodeForProfile,
  findOrCreateGoogleUser,
  GOOGLE_OAUTH_COOKIE,
  resolveGoogleRedirectUri,
  verifyOAuthCookiePayload,
} from "@/lib/google-oauth";
import { createSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  const redirectWithError = (code: string) => {
    const res = NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(code)}`, request.nextUrl.origin)
    );
    res.cookies.delete(GOOGLE_OAUTH_COOKIE);
    return res;
  };

  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(
      oauthError === "access_denied" ? "oauth_cancelled" : "oauth_failed"
    );
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const rawCookie = request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value;
  const cookiePayload = verifyOAuthCookiePayload(rawCookie);

  if (
    !code ||
    !state ||
    !cookiePayload ||
    !constantTimeEquals(state, cookiePayload.state)
  ) {
    return redirectWithError("oauth_state");
  }

  try {
    const redirectUri = resolveGoogleRedirectUri(request.nextUrl.origin);
    const profile = await exchangeGoogleCodeForProfile({
      code,
      codeVerifier: cookiePayload.codeVerifier,
      redirectUri,
    });

    const { userId } = await findOrCreateGoogleUser({
      profile,
      timezone: cookiePayload.timezone,
    });

    const userAgent = request.headers.get("user-agent") ?? undefined;
    await createSession(userId, userAgent);

    const response = NextResponse.redirect(
      new URL(cookiePayload.nextPath, request.nextUrl.origin)
    );
    response.cookies.delete(GOOGLE_OAUTH_COOKIE);
    return response;
  } catch (err) {
    console.error("[googleOAuthCallback]", err);
    if (err instanceof Error) {
      if (err.message === "OAUTH_EMAIL_UNVERIFIED") {
        return redirectWithError("oauth_unverified");
      }
      if (err.message === "OAUTH_ACCOUNT_CONFLICT") {
        return redirectWithError("oauth_conflict");
      }
      if (err.message === "OAUTH_UNCONFIGURED") {
        return redirectWithError("oauth_unconfigured");
      }
    }
    return redirectWithError("oauth_failed");
  }
}
