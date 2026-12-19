import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  assertCanDeleteTool,
  assertCanEditTool,
  requireUser,
} from "./lib/auth";

export const TOOL_CATEGORIES = [
  "Power Tools",
  "Hand Tools",
  "Garden & Lawn",
  "Ladders & Access",
  "Automotive",
  "Painting & Prep",
  "Plumbing & Electrical",
  "Other",
] as const;

const conditionValidator = v.union(
  v.literal("New"),
  v.literal("Good"),
  v.literal("Fair"),
  v.literal("Well-used")
);

/**
 * PUBLIC (unauthenticated) query.
 * Data minimization: returns ONLY `_id`, `name`, and `category` for available tools.
 * Zero owner IDs, display names, emails, or descriptions are exposed publicly.
 */
export const listPublicTools = query({
  args: {},
  handler: async (ctx) => {
    const available = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("isAvailable", true))
      .order("desc")
      .take(50);

    return available.map((t) => ({
      _id: t._id,
      name: t.name,
      category: t.category,
    }));
  },
});

/**
 * Authenticated catalog view with category filtering and safe lender display metadata
 * (never exposes lender email or private identifiers).
 */
export const listCatalog = query({
  args: {
    category: v.optional(v.string()),
  },
  handler: async (ctx, { category }) => {
    const me = await requireUser(ctx);

    const tools =
      category && category !== "All"
        ? await ctx.db
            .query("tools")
            .withIndex("by_category", (q) => q.eq("category", category))
            .order("desc")
            .collect()
        : await ctx.db.query("tools").order("desc").collect();

    const ownerCache = new Map<
      string,
      { displayName: string; trustedLender: boolean }
    >();

    const results = [];
    for (const tool of tools) {
      let ownerInfo = ownerCache.get(tool.ownerId);
      if (!ownerInfo) {
        const owner = await ctx.db.get(tool.ownerId);
        ownerInfo = {
          displayName: owner?.displayName ?? "Neighbor",
          trustedLender: owner?.trustedLender ?? false,
        };
        ownerCache.set(tool.ownerId, ownerInfo);
      }

      results.push({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        isAvailable: tool.isAvailable,
        isOwnTool: tool.ownerId === me._id,
        ownerId: tool.ownerId,
        ownerDisplayName: ownerInfo.displayName,
        ownerTrustedLender: ownerInfo.trustedLender,
        createdAt: tool.createdAt,
      });
    }

    return results;
  },
});

export const listMyListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .collect();
  },
});

export const createTool = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const name = args.name.trim();
    const description = args.description.trim();
    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length > 400) {
      throw new Error("Description must be 400 characters or fewer.");
    }

    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: me._id,
      name,
      category: args.category.trim() || "Other",
      condition: args.condition,
      description,
      isAvailable: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: v.string(),
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found.");

    assertCanEditTool(me, tool.ownerId);

    const name = args.name.trim();
    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }

    await ctx.db.patch(args.toolId, {
      name,
      category: args.category.trim() || "Other",
      condition: args.condition,
      description: args.description.trim().slice(0, 400),
      updatedAt: Date.now(),
    });
    return { updated: true };
  },
});

export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new Error("Tool not found.");

    assertCanDeleteTool(me, tool.ownerId);

    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_toolId", (q) => q.eq("toolId", toolId))
      .collect();
    if (activeLoans.some((l) => l.status === "approved")) {
      throw new Error(
        "Cannot delete a tool while it has an active approved loan. Mark it returned first."
      );
    }

    await ctx.db.delete(toolId);
    return { deleted: true };
  },
});
