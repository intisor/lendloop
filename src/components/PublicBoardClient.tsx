"use client";

import Link from "next/link";
import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { Wrench, ShieldCheck, ArrowRight } from "lucide-react";
import { convexApi } from "@/lib/convexRefs";

export function PublicBoardClient() {
  const publicTools = useQuery(convexApi.tools.listPublicTools);

  return (
    <div className="min-h-screen bg-[#fafaf8] text-[#14171a]">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight">LendLoop</span>
          </div>

          <div className="flex items-center gap-3">
            <SignedOut>
              <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800"
                >
                  Sign in to lend or borrow
                  <ArrowRight className="h-4 w-4" />
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            </SignedIn>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-14">
        <section className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Neighborhood Tool-Lending Board
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
            Borrow what you need.
            <br />
            Lend what you don&apos;t.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-gray-600">
            Share drills, ladders, lawn gear, and specialty tools with verified
            neighbors. Public listings show only tool names and categories to
            protect member privacy until you sign in.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <SignedOut>
              <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800"
                >
                  Sign in to lend or borrow
                  <ArrowRight className="h-4 w-4" />
                </button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800"
              >
                Go to your neighborhood board
                <ArrowRight className="h-4 w-4" />
              </Link>
            </SignedIn>
          </div>
        </section>

        <section className="mt-14">
          <div className="flex items-baseline justify-between border-b border-gray-200 pb-3">
            <h2 className="text-lg font-semibold">Available Tools Nearby</h2>
            <span className="text-xs text-gray-500">
              Read-only preview &middot; Name &amp; category only
            </span>
          </div>

          {publicTools === undefined ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-24 animate-pulse rounded-xl border border-gray-200 bg-white p-5"
                />
              ))}
            </div>
          ) : publicTools.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
              <p className="text-sm font-medium text-gray-700">
                No tools are currently listed as available.
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Sign in to list the first tool in your neighborhood.
              </p>
            </div>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {publicTools.map((tool) => (
                <li
                  key={tool._id}
                  className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs"
                >
                  <span className="inline-block rounded-md bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                    {tool.category}
                  </span>
                  <h3 className="mt-2.5 text-base font-semibold text-gray-900">
                    {tool.name}
                  </h3>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
