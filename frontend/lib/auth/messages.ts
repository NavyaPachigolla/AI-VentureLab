export function getAuthErrorMessage(error: {
  message?: string;
  code?: string;
  name?: string;
  status?: number;
} | null) {
  const code = error?.code?.toLowerCase() ?? "";
  const message = error?.message?.toLowerCase() ?? "";
  const name = error?.name?.toLowerCase() ?? "";

  if (
    name === "authretryablefetcherror" ||
    error?.status === 0 ||
    message.includes("failed to fetch") ||
    message.includes("fetch failed")
  ) {
    return "Unable to reach Supabase authentication. Please confirm your Supabase project is active (not paused) and that NEXT_PUBLIC_SUPABASE_URL in frontend/.env.local is correct, then restart the dev server.";
  }

  if (
    code === "email_not_confirmed" ||
    message.includes("email not confirmed")
  ) {
    return "Please confirm your email before signing in. Check your inbox for the confirmation link.";
  }

  if (
    code === "invalid_credentials" ||
    message.includes("invalid login credentials")
  ) {
    return "Invalid email or password.";
  }

  if (code === "user_already_exists" || message.includes("already registered")) {
    return "An account with this email already exists. Try signing in instead.";
  }

  if (message.includes("password")) {
    return error?.message || "Please choose a stronger password.";
  }

  if (error?.message?.trim()) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}

export function getAuthCallbackErrorMessage(errorCode: string | null | undefined) {
  if (errorCode === "auth_callback") {
    return "Email confirmation failed or the link has expired. Please try signing in or request a new confirmation email.";
  }

  return null;
}
