"use client";

import { createContext, useContext } from "react";

import type { AuthUserView } from "@/lib/auth/user-display";

const DashboardUserContext = createContext<AuthUserView | null>(null);

export function DashboardUserProvider({
  user,
  children,
}: {
  user: AuthUserView;
  children: React.ReactNode;
}) {
  return (
    <DashboardUserContext.Provider value={user}>
      {children}
    </DashboardUserContext.Provider>
  );
}

export function useDashboardUser() {
  const user = useContext(DashboardUserContext);
  if (!user) {
    throw new Error("useDashboardUser must be used within DashboardUserProvider.");
  }
  return user;
}
