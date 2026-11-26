"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SuperAdminUser } from "@/lib/types/super-admin";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: SuperAdminUser | null;
  hydrated: boolean;
  sidebarCollapsed: boolean;
  darkMode: boolean;
  setSession: (
    accessToken: string,
    refreshToken: string | null,
    user: SuperAdminUser,
  ) => void;
  updateUser: (user: SuperAdminUser) => void;
  logout: () => void;
  toggleSidebar: () => void;
  toggleDarkMode: () => void;
  setHydrated: (value: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      hydrated: false,
      sidebarCollapsed: false,
      darkMode: false,

      setSession: (accessToken, refreshToken, user) =>
        set({ accessToken, refreshToken, user }),

      updateUser: (user) => set({ user }),

      logout: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
        }),

      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      toggleDarkMode: () =>
        set((state) => ({ darkMode: !state.darkMode })),

      setHydrated: (value) => set({ hydrated: value }),
    }),
    {
      name: "studentspark_superadmin_auth",
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        sidebarCollapsed: state.sidebarCollapsed,
        darkMode: state.darkMode,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
