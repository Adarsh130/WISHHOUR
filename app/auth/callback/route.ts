import { NextResponse } from "next/server";
import { session } from "@/lib/db";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await (await session()).auth.exchangeCodeForSession(code);
    if (!error) {
      const next = url.searchParams.get("next");
      const destination =
        next === "booking"
          ? "/book"
          : next && /^\/(book|checkout|create|edit|dashboard|admin)(\/|$)/.test(next)
            ? next
            : "/dashboard";
      return NextResponse.redirect(new URL(destination, origin));
    }
  }
  return NextResponse.redirect(new URL("/login?expired=1", origin));
}
