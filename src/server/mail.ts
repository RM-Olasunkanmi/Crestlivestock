// Email boundary. Small interface so identity flows (password reset, future invites-by-email)
// never couple directly to one delivery provider -- matches this repo's existing storage-boundary
// pattern (see capture-storage.ts).
export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>;
  sendInvitation(to: string, inviteUrl: string, organizationName: string): Promise<void>;
}

// No SMTP/API provider is configured in this environment. This adapter never sends anything over
// the network; it only records what would have been sent, so callers (and tests) can assert on
// intent without claiming real delivery. Using it in production is a deliberate, visible choice,
// not a silent fallback -- configuredMailer() below only returns it when no provider is set, and
// callers must not present that as "email sent" to an end user (see auth-actions.ts / docs).
export class DevMailer implements Mailer {
  readonly sent: Array<{ type: "reset" | "invite"; to: string; url: string }> = [];
  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    this.sent.push({ type: "reset", to, url: resetUrl });
    logEvent("dev_mail_captured", { type: "password_reset" });
  }
  async sendInvitation(to: string, inviteUrl: string, organizationName: string): Promise<void> {
    this.sent.push({ type: "invite", to, url: inviteUrl });
    logEvent("dev_mail_captured", { type: "invitation", organizationNamed: organizationName.length > 0 });
  }
}

const globalMailer = globalThis as typeof globalThis & { crestMailer?: Mailer };

// No real provider is wired up (see docs/PRODUCTION_INFRASTRUCTURE_HANDOFF.md, Email Adapter):
// this always returns the dev adapter today. The seam exists so a real provider (e.g. an SMTP or
// HTTP email API) can be added here later without touching callers.
export function configuredMailer(): Mailer {
  return globalMailer.crestMailer ??= new DevMailer();
}
import { logEvent } from "./observability";
