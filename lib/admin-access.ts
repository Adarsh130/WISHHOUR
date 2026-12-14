import "server-only";
import type { User } from "@supabase/supabase-js";

// Only use the authenticated user returned by Supabase Auth, never profile
// email or editable user metadata. The admin role is checked separately.
export function isVerifiedOwner(user: User) {
  return Boolean(user.email_confirmed_at) &&
    user.email?.toLowerCase() === "adarshpaswan1106@gmail.com";
}
