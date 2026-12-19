import { makeFunctionReference } from "convex/server";

export type ToolCondition = "New" | "Good" | "Fair" | "Well-used";
export type LoanStatus = "pending" | "approved" | "declined" | "returned";

export interface PublicTool {
  _id: string;
  name: string;
  category: string;
}

export interface CatalogTool {
  _id: string;
  name: string;
  category: string;
  condition: ToolCondition;
  description: string;
  isAvailable: boolean;
  isOwnTool: boolean;
  ownerId: string;
  ownerDisplayName: string;
  ownerTrustedLender: boolean;
  createdAt: number;
}

export interface MyTool {
  _id: string;
  name: string;
  category: string;
  condition: ToolCondition;
  description: string;
  isAvailable: boolean;
  createdAt: number;
}

export interface AutomationEvent {
  _id: string;
  eventType: string;
  status: "sent" | "failed" | "skipped";
  summary: string;
  createdAt: number;
}

export interface HydratedLoan {
  _id: string;
  toolId: string;
  toolName: string;
  toolCategory: string;
  lenderId: string;
  lenderName: string;
  lenderTrusted: boolean;
  borrowerId: string;
  borrowerName: string;
  startDate: string;
  endDate: string;
  status: LoanStatus;
  isOverdue: boolean;
  note: string;
  reminderCount: number;
  lastReminderAt?: number;
  createdAt: number;
  automationEvents: AutomationEvent[];
}

export interface CurrentUser {
  _id: string;
  displayName: string;
  role: "user" | "admin";
  trustedLender: boolean;
}

export interface AdminMember {
  _id: string;
  displayName: string;
  role: "user" | "admin";
  trustedLender: boolean;
  createdAt: number;
}

export const convexApi = {
  users: {
    ensureCurrentUser: makeFunctionReference<"mutation">("users:ensureCurrentUser"),
    getMe: makeFunctionReference<"query", Record<string, never>, CurrentUser | null>("users:getMe"),
    setTrustedLender: makeFunctionReference<"mutation">("users:setTrustedLender"),
    listMembersForAdmin: makeFunctionReference<"query", Record<string, never>, AdminMember[]>(
      "users:listMembersForAdmin"
    ),
  },
  tools: {
    listPublicTools: makeFunctionReference<"query", Record<string, never>, PublicTool[]>(
      "tools:listPublicTools"
    ),
    listCatalog: makeFunctionReference<"query", { category?: string }, CatalogTool[]>(
      "tools:listCatalog"
    ),
    listMyListings: makeFunctionReference<"query", Record<string, never>, MyTool[]>(
      "tools:listMyListings"
    ),
    createTool: makeFunctionReference<"mutation">("tools:createTool"),
    updateTool: makeFunctionReference<"mutation">("tools:updateTool"),
    deleteTool: makeFunctionReference<"mutation">("tools:deleteTool"),
  },
  loans: {
    requestBorrow: makeFunctionReference<"mutation">("loans:requestBorrow"),
    respondToRequest: makeFunctionReference<"mutation">("loans:respondToRequest"),
    markReturned: makeFunctionReference<"mutation">("loans:markReturned"),
    listMyRequests: makeFunctionReference<"query", Record<string, never>, HydratedLoan[]>(
      "loans:listMyRequests"
    ),
    listIncomingRequests: makeFunctionReference<"query", Record<string, never>, HydratedLoan[]>(
      "loans:listIncomingRequests"
    ),
    listAllLoans: makeFunctionReference<"query", Record<string, never>, HydratedLoan[]>(
      "loans:listAllLoans"
    ),
  },
};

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
