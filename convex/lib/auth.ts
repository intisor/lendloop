import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { canDeleteTool, canEditTool } from "./rbac";

export * from "./rbac";

/**
 * Server-side authenticated user lookup. Never trusts client-supplied userId or role.
 */
export async function getAuthenticatedUser(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

export async function requireUser(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users">> {
  const user = await getAuthenticatedUser(ctx);
  if (!user) {
    throw new Error("Unauthorized: please sign in to perform this action.");
  }
  return user;
}

export async function requireAdmin(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new Error("Forbidden: admin role required.");
  }
  return user;
}

export function assertCanDeleteTool(
  user: Doc<"users">,
  ownerId: Id<"users">
): void {
  if (!canDeleteTool(user, ownerId)) {
    throw new Error("Forbidden: only the listing owner or an admin can delete this tool.");
  }
}

export function assertCanEditTool(
  user: Doc<"users">,
  ownerId: Id<"users">
): void {
  if (!canEditTool(user, ownerId)) {
    throw new Error("Forbidden: only the listing owner can edit this tool.");
  }
}
