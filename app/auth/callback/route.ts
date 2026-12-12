import { NextResponse } from "next/server";
import { session } from "@/lib/db";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = process.env.SITE_URL || url.origin;
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await (await session()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/dashboard", origin));
  }
  return NextResponse.redirect(new URL("/login?expired=1", origin));
}
