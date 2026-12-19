import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { verifySignedPayload } from "./lib/hmac";

const http = httpRouter();

/**
 * Signed endpoint for n8n daily scheduled workflow to fetch overdue loans.
 * Signature covers `${timestamp}.GET:/api/overdue-loans`.
 */
http.route({
  path: "/api/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET ?? "";
    const timestamp = request.headers.get("X-LendLoop-Timestamp");
    const signature = request.headers.get("X-LendLoop-Signature");

    const check = await verifySignedPayload({
      secret,
      timestamp,
      signature,
      payload: "GET:/api/overdue-loans",
    });

    if (!check.ok) {
      return new Response(JSON.stringify({ error: check.reason }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const asOfDate = new Date().toISOString().slice(0, 10);
    const loans = await ctx.runQuery(internal.loans.getOverdueLoansInternal, {
      asOfDate,
    });

    return new Response(JSON.stringify({ asOfDate, count: loans.length, loans }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

/**
 * Signed, idempotent write-back endpoint for n8n to record overdue reminder status.
 * Signature covers `${timestamp}.${rawBody}`.
 */
http.route({
  path: "/api/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET ?? "";
    const timestamp = request.headers.get("X-LendLoop-Timestamp");
    const signature = request.headers.get("X-LendLoop-Signature");
    const rawBody = await request.text();

    const check = await verifySignedPayload({
      secret,
      timestamp,
      signature,
      payload: rawBody,
    });

    if (!check.ok) {
      return new Response(JSON.stringify({ error: check.reason }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    let parsed: {
      loanId?: string;
      idempotencyKey?: string;
      status?: "sent" | "failed";
      summary?: string;
    };

    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (
      !parsed.loanId ||
      !parsed.idempotencyKey ||
      (parsed.status !== "sent" && parsed.status !== "failed")
    ) {
      return new Response(
        JSON.stringify({
          error: "loanId, idempotencyKey, and status ('sent' | 'failed') are required",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const result = await ctx.runMutation(
      internal.loans.recordReminderStatusInternal,
      {
        loanId: parsed.loanId as Id<"loans">,
        idempotencyKey: parsed.idempotencyKey,
        status: parsed.status,
        summary: parsed.summary ?? `Overdue reminder ${parsed.status}`,
      }
    );

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
