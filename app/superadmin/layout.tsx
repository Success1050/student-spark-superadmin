import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "StudentSpark SuperAdmin — Restricted Command Center",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function SuperAdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
