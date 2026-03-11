import type { ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { AuthProvider } from "@/components/layout/auth-provider";
import { ProtectedRoute } from "@/components/layout/protected-route";

export default function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthProvider>
      <ProtectedRoute>
        <div className="min-h-screen xl:flex">
          <AppSidebar />
          <main className="flex-1 px-4 pb-28 pt-5 sm:px-6 xl:px-10 xl:pb-10 xl:pt-8">
            {children}
          </main>
        </div>
      </ProtectedRoute>
    </AuthProvider>
  );
}
