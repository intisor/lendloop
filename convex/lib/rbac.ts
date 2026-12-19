export type UserRole = "user" | "admin";

export interface AuthActor {
  _id: string;
  role: UserRole;
}

/**
 * Pure RBAC policy helpers — shared by Convex server guards and unit tests.
 */
export function canEditTool(actor: AuthActor, ownerId: string): boolean {
  return actor._id === ownerId;
}

export function canDeleteTool(actor: AuthActor, ownerId: string): boolean {
  return actor.role === "admin" || actor._id === ownerId;
}

export function canRespondToLoan(
  actor: AuthActor,
  lenderId: string
): boolean {
  return actor._id === lenderId;
}

export function canMarkLoanReturned(
  actor: AuthActor,
  lenderId: string
): boolean {
  return actor.role === "admin" || actor._id === lenderId;
}

export function canViewAllLoans(actor: AuthActor): boolean {
  return actor.role === "admin";
}

export function canToggleTrustedLender(actor: AuthActor): boolean {
  return actor.role === "admin";
}
