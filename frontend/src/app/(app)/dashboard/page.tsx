"use client";
import { useAudience } from "@/lib/audience/context";
import { AnalystDashboard } from "./_views/Analyst";
import { ExecutiveDashboard } from "./_views/Executive";
import { SimpleDashboard } from "./_views/Simple";
import { StartBanner } from "./_views/StartBanner";

/** One route, three audiences: each view is written for its reader, not just filtered. */
export default function DashboardPage() {
  const a = useAudience();
  const view = a === "executive" ? <ExecutiveDashboard key="executive" /> : a === "analyst" ? <AnalystDashboard key="analyst" /> : <SimpleDashboard key="simple" />;
  return <><StartBanner />{view}</>;
}
