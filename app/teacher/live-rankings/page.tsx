"use client";

import React from "react";
import { LiveRankingsWebBoard } from "@/components/grading/LiveRankingsWebBoard";

export default function TeacherLiveRankingsPage() {
  return <LiveRankingsWebBoard role="TEACHER" backHref="/teacher" />;
}
