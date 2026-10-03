import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSafeRedirectPath } from "@/lib/auth/redirect";

export const metadata: Metadata = {
  title: "Sign in — AI VentureLab",
};

type LoginPageProps = {
  searchParams: Promise<{
    next?: string;
    error?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;

  return (
    <AuthShell
      title="Sign in"
      description="Access your AI VentureLab workspace."
    >
      <LoginForm
        nextPath={getSafeRedirectPath(params.next)}
        errorCode={params.error}
      />
    </AuthShell>
  );
}
