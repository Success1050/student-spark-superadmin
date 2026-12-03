"use client";

import React, { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { GlobalLoader } from "@/components/ui/GlobalLoader";
import { ConfirmDialogHost } from "@/components/ui/ConfirmDialogHost";
import { PwaSupport } from "@/components/pwa/PwaSupport";
import { useAuthStore } from "@/store/auth.store";
import { useWebAuthStore } from "@/store/web-auth.store";

function DarkModeSync() {
  const pathname = usePathname();
  const saDarkMode = useAuthStore((s) => s.darkMode);
  const webDarkMode = useWebAuthStore((s) => s.darkMode);
  const isSuperAdminRoute = pathname.startsWith("/superadmin");
  const darkMode = isSuperAdminRoute ? saDarkMode : webDarkMode;

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <DarkModeSync />
        <GlobalLoader />
        <PwaSupport />
      </Suspense>
      {children}
      <ConfirmDialogHost />
      <Toaster
        position="top-right"
        richColors
        closeButton
        toastOptions={{
          duration: 3800,
        }}
      />
    </QueryClientProvider>
  );
}
