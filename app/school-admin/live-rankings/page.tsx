"use client";

import React from "react";
import { LiveRankingsWebBoard } from "@/components/grading/LiveRankingsWebBoard";

export default function SchoolAdminLiveRankingsPage() {
  return <LiveRankingsWebBoard role="SCHOOL_ADMIN" backHref="/school-admin" />;
}
