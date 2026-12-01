import { NextResponse } from "next/server";

export async function GET() {
  try {
    // A lightweight health check — just confirms the app is responding.
    // For a full DB ping, the dashboard page itself exercises the DB on load.
    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version ?? "0.1.0",
    });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
