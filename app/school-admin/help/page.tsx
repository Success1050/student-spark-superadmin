"use client";

import Link from "next/link";
import { HelpSupportCenter } from "@/components/support/HelpSupportCenter";

/** School admins contact StudentSpark directly. */
export default function SchoolAdminContactStudentSparkPage() {
  return (
    <HelpSupportCenter
      backHref="/school-admin"
      title="Contact StudentSpark"
      extraLinks={
        <>
          <span>·</span>
          <Link href="/school-admin/support-tickets" className="hover:underline">
            Tickets from your school
          </Link>
        </>
      }
    />
  );
}
