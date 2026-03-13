"use client";

import type { ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen xl:flex">
      <AppSidebar />
      <main className="flex-1 px-4 pb-28 pt-5 sm:px-6 xl:px-10 xl:pb-10 xl:pt-8">
        {children}
      </main>
    </div>
  );
}
