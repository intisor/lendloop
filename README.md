<p align="center">
  <img src="./assets/hero-banner.svg" alt="LendLoop — Privacy-First Tool Lending with Convex RBAC & HMAC n8n" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-09090b?style=flat-square&labelColor=09090b&color=27272a" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/Convex-RBAC-09090b?style=flat-square&labelColor=09090b&color=27272a" alt="Convex" />
  <img src="https://img.shields.io/badge/Webhooks-HMAC--SHA256-09090b?style=flat-square&labelColor=09090b&color=22c55e" alt="HMAC-SHA256" />
  <img src="https://img.shields.io/badge/Tests-7%2F7%20Vitest-09090b?style=flat-square&labelColor=09090b&color=22c55e" alt="7/7 Vitest" />
  <a href="https://intitech.dev/work/lendloop.html"><img src="https://img.shields.io/badge/Case%20Study-INTITECH-09090b?style=flat-square&labelColor=09090b&color=27272a" alt="Case Study" /></a>
</p>

# LendLoop

**Borrow what you need. Lend what you don't.**

LendLoop is a neighborhood tool-lending board with automated request notifications and daily overdue loan reminders, built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Clerk**, **Convex**, and **n8n**.

---

## Architecture Overview

```mermaid
flowchart LR
  User["Browser (Next.js App Router)"] -->|Clerk Auth JWT| Clerk["Clerk Auth"]
  User -->|Queries & Mutations| Convex["Convex Backend (RBAC + DB)"]
  Convex -->|Signed HMAC POST| N8N1["n8n Workflow 01: Request Notification"]
  N8N2["n8n Workflow 02: Daily Overdue Reminders"] -->|Signed HMAC GET /api/overdue-loans| Convex
  N8N2 -->|Signed HMAC POST /api/reminder-status (Idempotent)| Convex
  N8N1 -.->|On Failure| N8N3["n8n Workflow 03: Error Handler"]
  N8N2 -.->|On Failure| N8N3
```

### Key Features Implemented
- **Public Board (`/`):** Branded landing page with read-only available tools fetched from Convex (`tools:listPublicTools`), returning **only tool name and category** (zero owner details or PII), paired with Clerk sign-in.
- **Authenticated Dashboard (`/dashboard`):**
  - **Browse Tools:** Category filtering, availability status, `"Trusted Lender"` badges, and date-range borrow request modal.
  - **My Listings:** Create, edit, and delete own tool listings (`name`, `category`, `condition`, `description`).
  - **My Requests & Incoming Requests:** Track borrow requests, approve/decline requests on own tools, mark approved loans as returned, and view **recent automation activity** on each loan.
  - **Admin Console:** Role-gated (`admin`) view to audit all platform loans, remove any listing, and mark/revoke `"Trusted Lender"` badges.
- **Automated Workflows (`n8n/workflows/`):**
  - `01-request-notification.json`: Verifies HMAC-SHA256 signature & replay window, sends minimal notification payload on request create/approve/decline/return, retries 3x on failure.
  - `02-overdue-reminders.json`: Daily scheduled fetch from Convex `/api/overdue-loans`, sends reminders, and posts **idempotent** write-backs (`overdue:{loanId}:{YYYY-MM-DD}`) to `/api/reminder-status`.
  - `03-error-handler.json`: Dedicated error workflow logging sanitized failure metadata without leaking headers or secrets.

---

## Security & Data-Minimization Decisions

1. **Server-Side RBAC (Never UI-Only):**
   Every Convex query and mutation resolves the caller from `ctx.auth.getUserIdentity()` (`convex/lib/auth.ts`). Client-supplied user IDs or roles are never trusted:
   - `user` role can only edit/delete their own listings and act only on loans where they are the lender/borrower.
   - `admin` role is read exclusively from verified Clerk JWT claims or server-side DB records—clients cannot self-escalate.
2. **Strict Data Minimization:**
   - Public unauthenticated queries (`tools:listPublicTools`) project **only `{ _id, name, category }`** at the database query layer so owner IDs, names, emails, and notes never cross the wire.
   - Outbound n8n webhook payloads carry only the minimum fields needed to compose the notification (`toolName`, `status`, `startDate`, `endDate`, recipient name/email, actor display name)—never full user documents or internal tokens.
3. **HMAC-SHA256 Signing & Replay Protection (`convex/lib/hmac.ts`):**
   - Both outbound Convex -> n8n webhooks and inbound n8n -> Convex HTTP actions sign `${timestamp}.${payload}` with a shared secret (`LENDLOOP_WEBHOOK_SECRET`), verify using constant-time comparison, and reject requests older than 5 minutes.
4. **Idempotent Write-Backs:**
   - `loans:recordReminderStatusInternal` checks the `idempotencyKeys` table before incrementing `reminderCount` or writing `automationEvents`, so n8n retries never create duplicate reminder logs.
5. **Zero Secrets in Code or Exported Workflows:**
   - Exported n8n workflow JSONs reference `$env.LENDLOOP_WEBHOOK_SECRET`, `$env.CONVEX_SITE_URL`, and named n8n Credentials—zero hardcoded keys or passwords.

---

## Local Setup

### 1. Prerequisites
- Node.js 20+
- Docker & Docker Compose (for local n8n)
- Free [Clerk](https://clerk.com) and [Convex](https://convex.dev) accounts

### 2. Install Dependencies & Configure Environment
```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`:
- `NEXT_PUBLIC_CONVEX_URL` (from `npx convex dev`)
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` & `CLERK_SECRET_KEY` (from Clerk Dashboard)
- `CLERK_JWT_ISSUER_DOMAIN` (create a Clerk JWT Template named `convex`; optionally include `"role": "{{user.public_metadata.role}}"` to grant `admin` via Clerk Public Metadata)
- `LENDLOOP_WEBHOOK_SECRET` (generate with `openssl rand -hex 32`)
- `CONVEX_SITE_URL` (your Convex HTTP actions URL, e.g. `https://<deployment>.convex.site`)

Set the same webhook env vars in your Convex deployment:
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-clerk-domain.clerk.accounts.dev
npx convex env set LENDLOOP_WEBHOOK_SECRET <same-32-byte-hex-secret>
npx convex env set N8N_REQUEST_NOTIFICATION_WEBHOOK_URL http://localhost:5678/webhook/lendloop-request-event
```

### 3. Run Convex + Next.js
```bash
# Terminal 1: start Convex dev server
npx convex dev

# Terminal 2: start Next.js app
npm run dev
```

### 4. Run Local n8n & Import Workflows
```bash
docker compose up -d
```
1. Open `http://localhost:5678` and sign in with your `N8N_BASIC_AUTH_*` credentials.
2. Create an SMTP credential (or swap the Email node for Mailpit/Resend/Slack in dev).
3. Import the three JSON files from `n8n/workflows/`:
   - `03-error-handler.json` (import first)
   - `01-request-notification.json`
   - `02-overdue-reminders.json`
4. Link `03-error-handler` as the Error Workflow in workflows `01` and `02`, attach your SMTP credential, and activate them.

### 5. Run Tests & Typecheck
```bash
npm test
npm run typecheck
npm run build
```

---

## What I Would Change for Production

- **Secret Rotation & Key Versioning:** Support dual-secret verification (`LENDLOOP_WEBHOOK_SECRET` + `LENDLOOP_WEBHOOK_SECRET_PREVIOUS`) with a key-id header so webhook secrets rotate with zero downtime.
- **Rate Limiting & Abuse Controls:** Add per-user mutation rate limits on borrow requests and tool creation, plus IP rate limiting on Convex HTTP endpoints.
- **Audit Logging & Retention:** Persist immutable audit logs for admin actions (listing removals, Trusted Lender changes) and enforce a retention policy on notification logs to avoid storing PII longer than needed.
- **Dead-Letter Queue & Alerting:** Route `03-error-handler` to Sentry/Datadog or an ops Slack channel with alerting on repeated webhook failures, and add a dead-letter table in Convex for failed outbound dispatches.
- **Automated E2E & Contract Tests:** Add Playwright flows covering Clerk sign-in, RBAC negative tests (non-owner mutation rejection), and a live Convex-to-n8n webhook smoke test in CI.


---

Built by [INTITECH](https://intitech.dev/) · [github.com/intisor](https://github.com/intisor)
