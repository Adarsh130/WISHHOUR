import "server-only";
import { isVerifiedOwner } from "./admin-access";
import type { User } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export function db() {
  return createSupabaseAdminClient();
}
export async function session() {
  return createSupabaseServerClient();
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export function deny(status: number, message: string): never {
  throw new HttpError(status, message);
}
export async function user() {
  const { data } = await (await session()).auth.getUser();
  return data.user ?? deny(401, "Sign in to continue.");
}
export async function hasAdminAccess(u: User) {
  if (!isVerifiedOwner(u)) return false;
  const { data, error } = await db()
    .from("profiles")
    .select("role")
    .eq("id", u.id)
    .single();
  return !error && data?.role === "admin";
}
export async function admin() {
  const u = await user();
  if (!(await hasAdminAccess(u))) deny(403, "Admin access required.");
  return u;
}
export async function requireUser() {
  return user();
}
export async function requireAdmin() {
  return admin();
}
export function checked<T>({
  data,
  error,
}: {
  data: T;
  error: { message: string } | null;
}): NonNullable<T> {
  if (error) throw new Error(error.message);
  return data!;
}
