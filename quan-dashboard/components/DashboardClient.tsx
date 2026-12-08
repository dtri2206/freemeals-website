"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import TrackingPanel from "@/components/TrackingPanel";
import ReportPanel from "@/components/ReportPanel";
import StatsPanel from "@/components/StatsPanel";
import OverviewPanel from "@/components/OverviewPanel";
import Sidebar, { type DashboardTab } from "@/components/Sidebar";
import { clearJsonCache, setJsonCacheScope } from "@/components/useCachedJson";

export default function DashboardClient({
  code,
  name,
  isAdmin,
}: {
  code: string;
  name: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  // Gan cache so lieu vao dung tai khoan dang dang nhap (xem useCachedJson.ts).
  setJsonCacheScope(`${isAdmin ? "admin" : "quan"}:${code}`);
  const [tab, setTab] = useState<DashboardTab>("tracking");
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    clearJsonCache();
    try {
      await fetch("/api/logout", { method: "POST" });
    } finally {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="app">
      <Sidebar
        tab={tab}
        onTabChange={setTab}
        isAdmin={isAdmin}
        name={name}
        loggingOut={loggingOut}
        onLogout={handleLogout}
      />

      <main className="main">
        {tab === "tracking" ? (
          <TrackingPanel isAdmin={isAdmin} />
        ) : tab === "report" ? (
          <ReportPanel locationName={name} isAdmin={isAdmin} />
        ) : tab === "stats" ? (
          <StatsPanel isAdmin={isAdmin} />
        ) : isAdmin ? (
          <OverviewPanel />
        ) : (
          <TrackingPanel isAdmin={isAdmin} />
        )}
      </main>
    </div>
  );
}
