import { NextResponse } from "next/server";
import { session } from "@/lib/db";

export async function POST(request: Request) {
  await (await session()).auth.signOut();
  const origin = process.env.SITE_URL || new URL(request.url).origin;
  return NextResponse.redirect(new URL("/", origin), 303);
}
