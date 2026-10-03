import { AuthRequiredError } from "@/lib/auth/errors";
import { toAuthUserView, type AuthUserView } from "@/lib/auth/user-display";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getSessionUser() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

export async function getAuthUserView(): Promise<AuthUserView | null> {
  const user = await getSessionUser();
  return user ? toAuthUserView(user) : null;
}

export async function requireSessionUser() {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthRequiredError();
  }
  return user;
}
