"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { OnboardingGuideView } from "@/components/onboarding/OnboardingGuideView";
import { useWebAuthStore } from "@/store/web-auth.store";
import { getRoleHomeRoute } from "@/lib/auth/role-routing";

export default function PublicHomePage() {
  const router = useRouter();
  const hydrated = useWebAuthStore((s) => s.hydrated);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const user = useWebAuthStore((s) => s.user);

  useEffect(() => {
    if (!hydrated) return;
    // If an authenticated user opens the PWA from Home Screen, take them directly to their portal
    if (accessToken && user && user.role !== "SUPER_ADMIN") {
      router.replace(getRoleHomeRoute(user.role));
    }
  }, [hydrated, accessToken, user, router]);

  return <OnboardingGuideView />;
}
