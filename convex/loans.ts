import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  canMarkLoanReturned,
  canRespondToLoan,
  requireAdmin,
  requireUser,
} from "./lib/auth";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertValidDateRange(startDate: string, endDate: string): void {
  if (!ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate)) {
    throw new Error("Dates must use YYYY-MM-DD format.");
  }
  if (endDate < startDate) {
    throw new Error("End date must be on or after start date.");
  }
}

async function hydrateLoans(
  ctx: { db: any },
  loans: Doc<"loans">[]
) {
  const results = [];
  for (const loan of loans) {
    const [tool, lender, borrower, events] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.lenderId),
      ctx.db.get(loan.borrowerId),
      ctx.db
        .query("automationEvents")
        .withIndex("by_loanId", (q: any) => q.eq("loanId", loan._id))
        .order("desc")
        .take(5),
    ]);

    const today = new Date().toISOString().slice(0, 10);
    const isOverdue = loan.status === "approved" && loan.endDate < today;

    results.push({
      _id: loan._id,
      toolId: loan.toolId,
      toolName: tool?.name ?? "Removed tool",
      toolCategory: tool?.category ?? "Other",
      lenderId: loan.lenderId,
      lenderName: lender?.displayName ?? "Neighbor",
      lenderTrusted: lender?.trustedLender ?? false,
      borrowerId: loan.borrowerId,
      borrowerName: borrower?.displayName ?? "Neighbor",
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      isOverdue,
      note: loan.note ?? "",
      reminderCount: loan.reminderCount,
      lastReminderAt: loan.lastReminderAt,
      createdAt: loan.createdAt,
      automationEvents: events.map((e: Doc<"automationEvents">) => ({
        _id: e._id,
        eventType: e.eventType,
        status: e.status,
        summary: e.summary,
        createdAt: e.createdAt,
      })),
    });
  }
  return results;
}

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    assertValidDateRange(args.startDate, args.endDate);

    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found.");
    if (!tool.isAvailable) {
      throw new Error("This tool is currently out on loan.");
    }
    if (tool.ownerId === me._id) {
      throw new Error("You cannot request to borrow your own tool.");
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      lenderId: tool.ownerId,
      borrowerId: me._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      note: args.note?.trim().slice(0, 240),
      reminderCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    const lender = await ctx.db.get(tool.ownerId);

    // Trigger n8n request notification with minimal fields only (data minimization)
    await ctx.scheduler.runAfter(0, internal.notifications.dispatchRequestEvent, {
      loanId,
      eventType: "request.created",
      toolName: tool.name,
      status: "pending",
      startDate: args.startDate,
      endDate: args.endDate,
      recipientRole: "lender",
      recipientName: lender?.displayName ?? "Neighbor",
      recipientEmail: lender?.email ?? "",
      actorName: me.displayName,
    });

    return loanId;
  },
});

export const respondToRequest = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, { loanId, decision }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Loan request not found.");

    if (!canRespondToLoan(me, loan.lenderId)) {
      throw new Error("Forbidden: only the tool owner can approve or decline this request.");
    }
    if (loan.status !== "pending") {
      throw new Error(`Cannot change status from ${loan.status}.`);
    }

    const tool = await ctx.db.get(loan.toolId);
    if (!tool) throw new Error("Associated tool no longer exists.");
    if (decision === "approved" && !tool.isAvailable) {
      throw new Error("Tool is already marked unavailable.");
    }

    const now = Date.now();
    await ctx.db.patch(loanId, { status: decision, updatedAt: now });
    if (decision === "approved") {
      await ctx.db.patch(tool._id, { isAvailable: false, updatedAt: now });
    }

    const borrower = await ctx.db.get(loan.borrowerId);

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchRequestEvent, {
      loanId,
      eventType: `request.${decision}`,
      toolName: tool.name,
      status: decision,
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientRole: "borrower",
      recipientName: borrower?.displayName ?? "Neighbor",
      recipientEmail: borrower?.email ?? "",
      actorName: me.displayName,
    });

    return { updated: true, status: decision };
  },
});

export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw new Error("Loan not found.");

    if (!canMarkLoanReturned(me, loan.lenderId)) {
      throw new Error("Forbidden: only the tool owner or an admin can mark a loan returned.");
    }
    if (loan.status !== "approved") {
      throw new Error("Only approved loans can be marked returned.");
    }

    const now = Date.now();
    await ctx.db.patch(loanId, { status: "returned", updatedAt: now });

    const tool = await ctx.db.get(loan.toolId);
    if (tool) {
      await ctx.db.patch(tool._id, { isAvailable: true, updatedAt: now });
    }

    const borrower = await ctx.db.get(loan.borrowerId);

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchRequestEvent, {
      loanId,
      eventType: "loan.returned",
      toolName: tool?.name ?? "Tool",
      status: "returned",
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientRole: "borrower",
      recipientName: borrower?.displayName ?? "Neighbor",
      recipientEmail: borrower?.email ?? "",
      actorName: me.displayName,
    });

    return { updated: true, status: "returned" };
  },
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrowerId", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .collect();
    return await hydrateLoans(ctx, loans);
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lenderId", (q) => q.eq("lenderId", me._id))
      .order("desc")
      .collect();
    return await hydrateLoans(ctx, loans);
  },
});

export const listAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await hydrateLoans(ctx, loans);
  },
});

/**
 * Internal query invoked by signed n8n overdue-reminder HTTP endpoint.
 * Returns only minimal fields needed to send reminders.
 */
export const getOverdueLoansInternal = internalQuery({
  args: {
    asOfDate: v.string(),
  },
  handler: async (ctx, { asOfDate }) => {
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const overdue = approved.filter((l) => l.endDate < asOfDate);
    const payload = [];
    for (const loan of overdue) {
      const [tool, borrower, lender] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
        ctx.db.get(loan.lenderId),
      ]);
      payload.push({
        loanId: loan._id,
        toolName: tool?.name ?? "Tool",
        endDate: loan.endDate,
        borrowerName: borrower?.displayName ?? "Neighbor",
        borrowerEmail: borrower?.email ?? "",
        lenderName: lender?.displayName ?? "Neighbor",
        reminderCount: loan.reminderCount,
      });
    }
    return payload;
  },
});

/**
 * Internal mutation called by Convex HTTP endpoint after n8n sends an overdue reminder.
 * Enforces idempotency via `idempotencyKeys` so n8n retries never double-count reminders.
 */
export const recordReminderStatusInternal = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    const existingKey = await ctx.db
      .query("idempotencyKeys")
      .withIndex("by_key", (q) => q.eq("key", args.idempotencyKey))
      .unique();

    if (existingKey) {
      return { duplicate: true, applied: false };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found.");
    }

    const now = Date.now();
    await ctx.db.insert("idempotencyKeys", {
      key: args.idempotencyKey,
      scope: "overdue_reminder",
      loanId: args.loanId,
      createdAt: now,
    });

    if (args.status === "sent") {
      await ctx.db.patch(args.loanId, {
        reminderCount: loan.reminderCount + 1,
        lastReminderAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: "overdue.reminder",
      status: args.status,
      summary: args.summary.slice(0, 240),
      idempotencyKey: args.idempotencyKey,
      createdAt: now,
    });

    return { duplicate: false, applied: true };
  },
});

export const logAutomationEventInternal = internalMutation({
  args: {
    loanId: v.id("loans"),
    eventType: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed"), v.literal("skipped")),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: args.eventType,
      status: args.status,
      summary: args.summary.slice(0, 240),
      createdAt: Date.now(),
    });
  },
});
