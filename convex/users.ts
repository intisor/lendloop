import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthenticatedUser, requireAdmin } from "./lib/auth";

/**
 * Sync the currently authenticated Clerk user into Convex `users`.
 * Role is derived ONLY from the verified Clerk JWT `role` claim (or preserved from DB).
 * Clients can never self-escalate to `admin`.
 */
export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const clerkId = identity.subject;
    const displayName =
      identity.name ||
      identity.nickname ||
      (identity.email ? identity.email.split("@")[0] : "Neighbor");
    const email = identity.email ?? "";
    const claimRole =
      (identity as Record<string, unknown>).role === "admin" ? "admin" : null;

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .unique();

    if (existing) {
      const nextRole = claimRole ?? existing.role;
      if (
        existing.displayName !== displayName ||
        existing.email !== email ||
        existing.role !== nextRole
      ) {
        await ctx.db.patch(existing._id, {
          displayName,
          email,
          role: nextRole,
        });
      }
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId,
      displayName,
      email,
      role: claimRole ?? "user",
      trustedLender: false,
      createdAt: Date.now(),
    });
  },
});

export const getMe = query({
  args: {},
  handler: async (ctx) => {
    const user = await getAuthenticatedUser(ctx);
    if (!user) return null;
    return {
      _id: user._id,
      displayName: user.displayName,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

/**
 * Admin-only: mark or unmark a lender as "Trusted Lender".
 */
export const setTrustedLender = mutation({
  args: {
    targetUserId: v.id("users"),
    trusted: v.boolean(),
  },
  handler: async (ctx, { targetUserId, trusted }) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(targetUserId);
    if (!target) throw new Error("User not found");
    await ctx.db.patch(targetUserId, { trustedLender: trusted });
    return { updated: true, targetUserId, trusted };
  },
});

/**
 * Admin-only: list all members (minimal fields) so admins can assign Trusted Lender badges.
 */
export const listMembersForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const all = await ctx.db.query("users").collect();
    return all.map((u) => ({
      _id: u._id,
      displayName: u.displayName,
      role: u.role,
      trustedLender: u.trustedLender,
      createdAt: u.createdAt,
    }));
  },
});
