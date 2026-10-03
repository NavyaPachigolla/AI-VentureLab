export type AuthUserView = {
  id: string;
  email: string;
  displayName: string;
  initials: string;
  greeting: string;
};

type AuthUserSource = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
};

function firstNonEmptyString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return null;
}

function greetingPrefix(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function getDisplayName(user: AuthUserSource) {
  const metadata = user.user_metadata ?? {};
  const fromMetadata = firstNonEmptyString(
    metadata.full_name,
    metadata.name,
    metadata.display_name
  );

  if (fromMetadata) return fromMetadata;

  const email = user.email?.trim();
  if (email) {
    const localPart = email.split("@")[0]?.trim();
    if (localPart) return localPart;
  }

  return "there";
}

export function getInitials(displayName: string, email?: string | null) {
  const source = displayName === "there" ? email?.trim() || displayName : displayName;
  const parts = source
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function toAuthUserView(user: AuthUserSource): AuthUserView {
  const email = user.email?.trim() || "";
  const displayName = getDisplayName(user);
  const firstName = displayName.split(/\s+/)[0] || displayName;

  return {
    id: user.id,
    email,
    displayName,
    initials: getInitials(displayName, email),
    greeting: `${greetingPrefix()}, ${firstName}`,
  };
}
