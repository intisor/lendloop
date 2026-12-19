import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { signPayload } from "./lib/hmac";

/**
 * Dispatches minimal, HMAC-signed webhook events from Convex to n8n.
 * Secrets are read exclusively from Convex environment variables.
 */
export const dispatchRequestEvent = internalAction({
  args: {
    loanId: v.id("loans"),
    eventType: v.string(),
    toolName: v.string(),
    status: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    recipientRole: v.union(v.literal("lender"), v.literal("borrower")),
    recipientName: v.string(),
    recipientEmail: v.string(),
    actorName: v.string(),
  },
  handler: async (ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_NOTIFICATION_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET;

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.loans.logAutomationEventInternal, {
        loanId: args.loanId,
        eventType: args.eventType,
        status: "skipped",
        summary: "n8n webhook URL or secret not configured in Convex env.",
      });
      return;
    }

    // Data minimization: send ONLY fields required to compose the notification
    const payloadObj = {
      eventType: args.eventType,
      loanId: args.loanId,
      toolName: args.toolName,
      status: args.status,
      startDate: args.startDate,
      endDate: args.endDate,
      recipientRole: args.recipientRole,
      recipientName: args.recipientName,
      recipientEmail: args.recipientEmail,
      actorName: args.actorName,
    };
    const rawBody = JSON.stringify(payloadObj);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await signPayload(secret, timestamp, rawBody);

    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": signature,
        },
        body: rawBody,
      });

      if (!res.ok) {
        throw new Error(`n8n responded with HTTP ${res.status}`);
      }

      await ctx.runMutation(internal.loans.logAutomationEventInternal, {
        loanId: args.loanId,
        eventType: args.eventType,
        status: "sent",
        summary: `Notification dispatched to ${args.recipientRole} (${args.recipientName}).`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown webhook error";
      await ctx.runMutation(internal.loans.logAutomationEventInternal, {
        loanId: args.loanId,
        eventType: args.eventType,
        status: "failed",
        summary: `Webhook delivery failed: ${message}`,
      });
    }
  },
});
