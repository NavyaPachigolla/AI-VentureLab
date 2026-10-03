import { redirect } from "next/navigation";

import { DashboardUserProvider } from "@/components/dashboard/dashboard-user-context";
import { getAuthUserView } from "@/lib/auth/session";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getAuthUserView();

  if (!user) {
    redirect("/login?next=/dashboard");
  }

  return <DashboardUserProvider user={user}>{children}</DashboardUserProvider>;
}
