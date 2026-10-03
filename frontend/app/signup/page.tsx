import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create account — AI VentureLab",
};

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your account"
      description="Save research projects to your own AI VentureLab workspace."
    >
      <SignupForm />
    </AuthShell>
  );
}
