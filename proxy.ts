import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { isVerifiedOwner } from "@/lib/admin-access";

const protectedRoutes = [
  /^\/book(?:\/|$)/,
  /^\/checkout(?:\/|$)/,
  /^\/create(?:\/|$)/,
  /^\/edit(?:\/|$)/,
  /^\/dashboard(?:\/|$)/,
  /^\/admin(?:\/|$)/,
];

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!protectedRoutes.some((route) => route.test(pathname))) {
    return NextResponse.next();
  }

  const response = NextResponse.next();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!isVerifiedOwner(user)) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role !== "admin") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/book/:path*",
    "/checkout/:path*",
    "/create/:path*",
    "/edit/:path*",
    "/dashboard/:path*",
    "/admin/:path*",
  ],
};
