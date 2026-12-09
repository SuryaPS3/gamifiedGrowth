import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { UsernameSchema } from "@/lib/validators";
import { and, ne, sql } from "drizzle-orm";

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("username") ?? "";
  const parsed = UsernameSchema.safeParse(raw);

  if (!parsed.success) {
    return NextResponse.json({
      valid: false,
      available: false,
      reason: parsed.error.errors[0].message,
    });
  }

  const username = parsed.data;
  const currentUser = await getCurrentUser();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(
      currentUser
        ? and(
            sql`LOWER(${users.username}) = LOWER(${username})`,
            ne(users.id, currentUser.id)
          )
        : sql`LOWER(${users.username}) = LOWER(${username})`
    )
    .limit(1);

  return NextResponse.json({
    valid: true,
    available: existing.length === 0,
    isCurrent:
      Boolean(currentUser?.username) &&
      currentUser!.username!.toLowerCase() === username.toLowerCase(),
  });
}
