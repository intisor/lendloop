"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import {
  Wrench,
  Plus,
  Trash2,
  Pencil,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Shield,
  Award,
  Activity,
  Clock,
} from "lucide-react";
import {
  convexApi,
  TOOL_CATEGORIES,
  type CatalogTool,
  type HydratedLoan,
  type MyTool,
  type ToolCondition,
} from "@/lib/convexRefs";

type TabKey = "browse" | "listings" | "requests" | "incoming" | "admin";

const CONDITIONS: ToolCondition[] = ["New", "Good", "Fair", "Well-used"];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function StatusBadge({ loan }: { loan: HydratedLoan }) {
  if (loan.isOverdue) {
    return (
      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
        Overdue
      </span>
    );
  }
  const map: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-teal-100 text-teal-800",
    declined: "bg-gray-200 text-gray-700",
    returned: "bg-emerald-100 text-emerald-800",
  };
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
        map[loan.status] ?? "bg-gray-100 text-gray-700"
      }`}
    >
      {loan.status}
    </span>
  );
}

function AutomationTrail({ loan }: { loan: HydratedLoan }) {
  if (!loan.automationEvents || loan.automationEvents.length === 0) {
    return null;
  }
  return (
    <div className="mt-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
        <Activity className="h-3.5 w-3.5 text-teal-700" />
        Recent automation activity
      </div>
      <ul className="mt-1.5 space-y-1">
        {loan.automationEvents.map((ev) => (
          <li
            key={ev._id}
            className="flex items-start justify-between gap-2 text-xs text-gray-600"
          >
            <span>
              <strong className="font-medium text-gray-800">
                {ev.eventType}
              </strong>{" "}
              ({ev.status}): {ev.summary}
            </span>
            <span className="shrink-0 text-[11px] text-gray-400">
              {new Date(ev.createdAt).toLocaleDateString()}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DashboardClient() {
  const ensureCurrentUser = useMutation(convexApi.users.ensureCurrentUser);
  const me = useQuery(convexApi.users.getMe);

  const [activeTab, setActiveTab] = useState<TabKey>("browse");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Borrow modal state
  const [borrowTarget, setBorrowTarget] = useState<CatalogTool | null>(null);
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(addDaysIso(3));
  const [borrowNote, setBorrowNote] = useState("");

  // Create / edit tool form state
  const [editingToolId, setEditingToolId] = useState<string | null>(null);
  const [toolName, setToolName] = useState("");
  const [toolCategory, setToolCategory] = useState<string>(TOOL_CATEGORIES[0]);
  const [toolCondition, setToolCondition] = useState<ToolCondition>("Good");
  const [toolDesc, setToolDesc] = useState("");

  useEffect(() => {
    ensureCurrentUser({}).catch(() => {});
  }, [ensureCurrentUser]);

  const catalog = useQuery(
    convexApi.tools.listCatalog,
    me ? { category: selectedCategory === "All" ? undefined : selectedCategory } : "skip"
  );
  const myListings = useQuery(convexApi.tools.listMyListings, me ? {} : "skip");
  const myRequests = useQuery(convexApi.loans.listMyRequests, me ? {} : "skip");
  const incomingRequests = useQuery(
    convexApi.loans.listIncomingRequests,
    me ? {} : "skip"
  );
  const allLoans = useQuery(
    convexApi.loans.listAllLoans,
    me?.role === "admin" ? {} : "skip"
  );
  const adminMembers = useQuery(
    convexApi.users.listMembersForAdmin,
    me?.role === "admin" ? {} : "skip"
  );

  const createTool = useMutation(convexApi.tools.createTool);
  const updateTool = useMutation(convexApi.tools.updateTool);
  const deleteTool = useMutation(convexApi.tools.deleteTool);
  const requestBorrow = useMutation(convexApi.loans.requestBorrow);
  const respondToRequest = useMutation(convexApi.loans.respondToRequest);
  const markReturned = useMutation(convexApi.loans.markReturned);
  const setTrustedLender = useMutation(convexApi.users.setTrustedLender);

  function notify(type: "ok" | "err", text: string) {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  }

  async function handleSaveTool(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editingToolId) {
        await updateTool({
          toolId: editingToolId,
          name: toolName,
          category: toolCategory,
          condition: toolCondition,
          description: toolDesc,
        });
        notify("ok", "Tool listing updated.");
      } else {
        await createTool({
          name: toolName,
          category: toolCategory,
          condition: toolCondition,
          description: toolDesc,
        });
        notify("ok", "Tool listed on the board.");
      }
      setEditingToolId(null);
      setToolName("");
      setToolCategory(TOOL_CATEGORIES[0]);
      setToolCondition("Good");
      setToolDesc("");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to save tool.");
    }
  }

  function startEdit(tool: MyTool) {
    setEditingToolId(tool._id);
    setToolName(tool.name);
    setToolCategory(tool.category);
    setToolCondition(tool.condition);
    setToolDesc(tool.description);
    setActiveTab("listings");
  }

  async function handleDeleteTool(toolId: string) {
    try {
      await deleteTool({ toolId });
      notify("ok", "Listing removed.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Could not delete listing.");
    }
  }

  async function handleBorrowSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!borrowTarget) return;
    try {
      await requestBorrow({
        toolId: borrowTarget._id,
        startDate,
        endDate,
        note: borrowNote || undefined,
      });
      setBorrowTarget(null);
      setBorrowNote("");
      notify("ok", "Borrow request submitted and notification queued.");
      setActiveTab("requests");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Borrow request failed.");
    }
  }

  async function handleDecision(loanId: string, decision: "approved" | "declined") {
    try {
      await respondToRequest({ loanId, decision });
      notify("ok", `Request ${decision}.`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function handleMarkReturned(loanId: string) {
    try {
      await markReturned({ loanId });
      notify("ok", "Loan marked as returned and tool is available again.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function handleToggleTrusted(targetUserId: string, trusted: boolean) {
    try {
      await setTrustedLender({ targetUserId, trusted });
      notify("ok", trusted ? "Marked as Trusted Lender." : "Removed Trusted Lender badge.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Admin action failed.");
    }
  }

  return (
    <div className="min-h-screen bg-[#fafaf8] text-[#14171a]">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">LendLoop</span>
              <span className="ml-2 hidden text-xs text-gray-500 sm:inline">
                Borrow what you need. Lend what you don&apos;t.
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            {me?.role === "admin" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
                <Shield className="h-3.5 w-3.5" />
                Admin
              </span>
            )}
            {me?.trustedLender && (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                <Award className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            <UserButton />
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6">
          {(
            [
              ["browse", "Browse Tools"],
              ["listings", "My Listings"],
              ["requests", "My Requests"],
              ["incoming", "Incoming Requests"],
              ...(me?.role === "admin" ? [["admin", "Admin Console"]] : []),
            ] as [TabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition ${
                activeTab === key
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {feedback && (
          <div
            className={`mb-6 rounded-lg border px-4 py-3 text-sm font-medium ${
              feedback.type === "ok"
                ? "border-teal-200 bg-teal-50 text-teal-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* BROWSE TOOLS */}
        {activeTab === "browse" && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-2xl font-bold">Neighborhood Tools</h1>
              <div className="flex flex-wrap gap-2">
                {["All", ...TOOL_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      selectedCategory === cat
                        ? "bg-teal-700 text-white"
                        : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalog?.map((tool) => (
                <div
                  key={tool._id}
                  className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                        {tool.category}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          tool.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {tool.isAvailable ? "Available" : "On Loan"}
                      </span>
                    </div>
                    <h2 className="mt-3 text-base font-semibold">{tool.name}</h2>
                    <p className="mt-1 text-xs text-gray-500">
                      Condition: {tool.condition} &middot; Lender:{" "}
                      <span className="font-medium text-gray-700">
                        {tool.ownerDisplayName}
                      </span>
                      {tool.ownerTrustedLender && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800">
                          <Award className="h-3 w-3" /> Trusted Lender
                        </span>
                      )}
                    </p>
                    <p className="mt-2 text-sm text-gray-600">{tool.description}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                    {tool.isOwnTool ? (
                      <span className="text-xs font-medium text-gray-400">
                        Your listing
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!tool.isAvailable}
                        onClick={() => setBorrowTarget(tool)}
                        className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-gray-300"
                      >
                        Request to Borrow
                      </button>
                    )}

                    {me?.role === "admin" && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTool(tool._id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* MY LISTINGS */}
        {activeTab === "listings" && (
          <section className="grid gap-8 lg:grid-cols-3">
            <form
              onSubmit={handleSaveTool}
              className="rounded-xl border border-gray-200 bg-white p-6 shadow-xs lg:col-span-1"
            >
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Plus className="h-5 w-5 text-teal-700" />
                {editingToolId ? "Edit Tool Listing" : "List a Tool"}
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Tool name
                  </label>
                  <input
                    required
                    value={toolName}
                    onChange={(e) => setToolName(e.target.value)}
                    placeholder="e.g. DeWalt 20V Cordless Drill"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Category
                  </label>
                  <select
                    value={toolCategory}
                    onChange={(e) => setToolCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    {TOOL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Condition
                  </label>
                  <select
                    value={toolCondition}
                    onChange={(e) => setToolCondition(e.target.value as ToolCondition)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700">
                    Short description
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={toolDesc}
                    onChange={(e) => setToolDesc(e.target.value)}
                    placeholder="Includes 2 batteries, charger, and masonry bit set."
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                  >
                    {editingToolId ? "Save Changes" : "Publish Listing"}
                  </button>
                  {editingToolId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingToolId(null);
                        setToolName("");
                        setToolDesc("");
                      }}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </form>

            <div className="space-y-4 lg:col-span-2">
              <h2 className="text-lg font-semibold">My Listings</h2>
              {myListings?.length === 0 && (
                <p className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                  You haven&apos;t listed any tools yet.
                </p>
              )}
              {myListings?.map((tool) => (
                <div
                  key={tool._id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{tool.name}</h3>
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                        {tool.category}
                      </span>
                      <span className="text-xs text-gray-500">
                        ({tool.condition})
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-600">{tool.description}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(tool)}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTool(tool._id)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* MY REQUESTS */}
        {activeTab === "requests" && (
          <section className="space-y-4">
            <h1 className="text-2xl font-bold">My Borrow Requests</h1>
            {myRequests?.length === 0 && (
              <p className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                You haven&apos;t requested any tools yet.
              </p>
            )}
            {myRequests?.map((loan) => (
              <div
                key={loan._id}
                className="rounded-xl border border-gray-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">{loan.toolName}</h2>
                    <p className="text-xs text-gray-500">
                      Lender: {loan.lenderName} &middot; {loan.startDate} to{" "}
                      {loan.endDate}
                    </p>
                  </div>
                  <StatusBadge loan={loan} />
                </div>
                {loan.note && (
                  <p className="mt-2 text-sm text-gray-600">Note: {loan.note}</p>
                )}
                {loan.reminderCount > 0 && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                    <Clock className="h-3.5 w-3.5" />
                    Overdue reminders sent: {loan.reminderCount}
                  </p>
                )}
                <AutomationTrail loan={loan} />
              </div>
            ))}
          </section>
        )}

        {/* INCOMING REQUESTS */}
        {activeTab === "incoming" && (
          <section className="space-y-4">
            <h1 className="text-2xl font-bold">Incoming Requests on Your Tools</h1>
            {incomingRequests?.length === 0 && (
              <p className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                No incoming requests yet.
              </p>
            )}
            {incomingRequests?.map((loan) => (
              <div
                key={loan._id}
                className="rounded-xl border border-gray-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold">{loan.toolName}</h2>
                    <p className="text-xs text-gray-500">
                      Requested by <strong>{loan.borrowerName}</strong> &middot;{" "}
                      {loan.startDate} to {loan.endDate}
                    </p>
                  </div>
                  <StatusBadge loan={loan} />
                </div>
                {loan.note && (
                  <p className="mt-2 text-sm text-gray-600">Note: {loan.note}</p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {loan.status === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDecision(loan._id, "approved")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(loan._id, "declined")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <XCircle className="h-4 w-4" /> Decline
                      </button>
                    </>
                  )}
                  {loan.status === "approved" && (
                    <button
                      type="button"
                      onClick={() => handleMarkReturned(loan._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <RotateCcw className="h-4 w-4" /> Mark as Returned
                    </button>
                  )}
                </div>

                <AutomationTrail loan={loan} />
              </div>
            ))}
          </section>
        )}

        {/* ADMIN CONSOLE */}
        {activeTab === "admin" && me?.role === "admin" && (
          <section className="space-y-8">
            <div>
              <h1 className="text-2xl font-bold">Admin Console</h1>
              <p className="text-sm text-gray-500">
                Server-enforced admin controls: manage Trusted Lender badges and
                audit all platform loans.
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-lg font-semibold">Members &amp; Trusted Lenders</h2>
              <div className="mt-4 divide-y divide-gray-100">
                {adminMembers?.map((member) => (
                  <div
                    key={member._id}
                    className="flex items-center justify-between py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">{member.displayName}</p>
                      <p className="text-xs text-gray-500">Role: {member.role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleTrusted(member._id, !member.trustedLender)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        member.trustedLender
                          ? "bg-teal-100 text-teal-900 hover:bg-teal-200"
                          : "border border-gray-300 text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" />
                      {member.trustedLender
                        ? "Trusted Lender (Revoke)"
                        : "Mark as Trusted Lender"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-semibold">All Platform Loans</h2>
              {allLoans?.map((loan) => (
                <div
                  key={loan._id}
                  className="rounded-xl border border-gray-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{loan.toolName}</h3>
                      <p className="text-xs text-gray-500">
                        {loan.borrowerName} borrowing from {loan.lenderName}{" "}
                        &middot; {loan.startDate} to {loan.endDate}
                      </p>
                    </div>
                    <StatusBadge loan={loan} />
                  </div>
                  <AutomationTrail loan={loan} />
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* BORROW REQUEST MODAL */}
      {borrowTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleBorrowSubmit}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold">Request: {borrowTarget.name}</h2>
            <p className="mt-1 text-xs text-gray-500">
              Lender: {borrowTarget.ownerDisplayName} ({borrowTarget.condition})
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  Start date
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">
                  End date
                </label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-medium text-gray-700">
                Optional note to lender
              </label>
              <textarea
                rows={2}
                value={borrowNote}
                onChange={(e) => setBorrowNote(e.target.value)}
                placeholder="Pickup around 6pm, returning Sunday evening."
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBorrowTarget(null)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
