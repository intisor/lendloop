import { describe, expect, it } from "vitest";
import { signPayload, verifySignedPayload } from "../convex/lib/hmac";
import {
  canDeleteTool,
  canEditTool,
  canMarkLoanReturned,
  canRespondToLoan,
  canToggleTrustedLender,
  canViewAllLoans,
} from "../convex/lib/rbac";

describe("HMAC webhook signing & verification", () => {
  const secret = "test_secret_32_bytes_minimum_value_1234";
  const payload = JSON.stringify({ loanId: "loan_123", status: "sent" });

  it("verifies a validly signed payload within the replay window", async () => {
    const nowMs = 1_750_000_000_000;
    const timestamp = String(Math.floor(nowMs / 1000));
    const sig = await signPayload(secret, timestamp, payload);

    const res = await verifySignedPayload({
      secret,
      timestamp,
      signature: sig,
      payload,
      nowMs,
    });
    expect(res).toEqual({ ok: true });
  });

  it("rejects a tampered payload", async () => {
    const nowMs = 1_750_000_000_000;
    const timestamp = String(Math.floor(nowMs / 1000));
    const sig = await signPayload(secret, timestamp, payload);

    const res = await verifySignedPayload({
      secret,
      timestamp,
      signature: sig,
      payload: JSON.stringify({ loanId: "loan_123", status: "failed" }),
      nowMs,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("Invalid HMAC signature");
  });

  it("rejects signatures outside the 5-minute replay window", async () => {
    const nowMs = 1_750_000_000_000;
    const staleTs = String(Math.floor(nowMs / 1000) - 600);
    const sig = await signPayload(secret, staleTs, payload);

    const res = await verifySignedPayload({
      secret,
      timestamp: staleTs,
      signature: sig,
      payload,
      nowMs,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("replay window");
  });

  it("rejects missing headers", async () => {
    const res = await verifySignedPayload({
      secret,
      timestamp: null,
      signature: null,
      payload,
    });
    expect(res.ok).toBe(false);
  });
});

describe("Server-side RBAC policy helpers", () => {
  const owner = { _id: "user_owner", role: "user" as const };
  const otherUser = { _id: "user_other", role: "user" as const };
  const admin = { _id: "user_admin", role: "admin" as const };

  it("allows only owners to edit tools, and owners or admins to delete tools", () => {
    expect(canEditTool(owner, "user_owner")).toBe(true);
    expect(canEditTool(otherUser, "user_owner")).toBe(false);
    expect(canEditTool(admin, "user_owner")).toBe(false);

    expect(canDeleteTool(owner, "user_owner")).toBe(true);
    expect(canDeleteTool(otherUser, "user_owner")).toBe(false);
    expect(canDeleteTool(admin, "user_owner")).toBe(true);
  });

  it("allows only lenders to approve/decline requests, and lenders or admins to mark returned", () => {
    expect(canRespondToLoan(owner, "user_owner")).toBe(true);
    expect(canRespondToLoan(otherUser, "user_owner")).toBe(false);

    expect(canMarkLoanReturned(owner, "user_owner")).toBe(true);
    expect(canMarkLoanReturned(otherUser, "user_owner")).toBe(false);
    expect(canMarkLoanReturned(admin, "user_owner")).toBe(true);
  });

  it("restricts platform-wide loan viewing and Trusted Lender badges to admins", () => {
    expect(canViewAllLoans(owner)).toBe(false);
    expect(canViewAllLoans(admin)).toBe(true);

    expect(canToggleTrustedLender(owner)).toBe(false);
    expect(canToggleTrustedLender(admin)).toBe(true);
  });
});
