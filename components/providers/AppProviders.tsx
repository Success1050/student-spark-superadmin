"use client";

import React, { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { Toaster } from "sonner";
import { GlobalLoader } from "@/components/ui/GlobalLoader";
import { ConfirmDialogHost } from "@/components/ui/ConfirmDialogHost";
import { PwaSupport } from "@/components/pwa/PwaSupport";
import { useAuthStore } from "@/store/auth.store";
import { useWebAuthStore } from "@/store/web-auth.store";
import { QUERY_CACHE_IDB_KEY } from "@/lib/constants/query";

const PERSIST_MAX_AGE_MS = 24 * 60 * 60_000;

// Near-static, non-sensitive views restored from IndexedDB so they show instantly on the next visit.
// Never add superadmin ("sa"), chats/DMs, notifications, finance/payments or other sensitive data here.
const PERSISTED_QUERY_PREFIXES: QueryKey[] = [
  ["web", "school-admin", "dashboard"],
  ["web", "school-admin", "hierarchy"],
  ["web", "school-admin", "terminology"],
  ["web", "teacher", "dashboard"],
  ["web", "teacher", "courses"],
  ["web", "teacher", "classes"],
  ["web", "tracker", "stats"],
  ["web", "finance", "banks"],
  ["web", "referrals", "banks"],
];

const isPersistedQueryKey = (key: QueryKey) =>
  PERSISTED_QUERY_PREFIXES.some((prefix) => prefix.every((part, i) => key[i] === part));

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
  const [persister] = useState(() => {
    // Persisted queries must outlive the persisted cache's maxAge in memory too.
    for (const prefix of PERSISTED_QUERY_PREFIXES) {
      queryClient.setQueryDefaults(prefix, { gcTime: PERSIST_MAX_AGE_MS });
    }
    return createAsyncStoragePersister({
      // IndexedDB only exists in the browser; without storage the persister is a no-op (SSR).
      storage:
        typeof window === "undefined"
          ? undefined
          : {
              getItem: (key: string) => idbGet<string>(key).then((v) => v ?? null),
              setItem: (key: string, value: string) => idbSet(key, value),
              removeItem: (key: string) => idbDel(key),
            },
      key: QUERY_CACHE_IDB_KEY,
    });
  });
  // A different (or no) signed-in user discards the persisted cache.
  const userId = useWebAuthStore((s) => s.user?.id);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: PERSIST_MAX_AGE_MS,
        buster: `web-v1-${userId || "anon"}`,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            Boolean(userId) && query.state.status === "success" && isPersistedQueryKey(query.queryKey),
        },
      }}
    >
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
    </PersistQueryClientProvider>
  );
}
