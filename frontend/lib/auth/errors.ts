export class AuthRequiredError extends Error {
  readonly code = "AUTH_REQUIRED" as const;

  constructor(message = "You must be signed in to continue.") {
    super(message);
    this.name = "AuthRequiredError";
  }
}
