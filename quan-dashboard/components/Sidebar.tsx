"use client";

import { useState } from "react";
import BrandMark from "@/components/BrandMark";

export type DashboardTab = "tracking" | "report" | "stats" | "overview";

const NAV_ITEMS: { tab: DashboardTab; label: string; icon: React.ReactNode }[] =
  [
    {
      tab: "tracking",
      label: "Theo dõi theo ngày",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 11.5L12 4L20 11.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 10.2V20H18V10.2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    },
    {
      tab: "report",
      label: "Xuất báo cáo",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path
            d="M6 3H15L19 7V21H6V3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M15 3V7H19"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M9 12.5H15"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M9 16.5H15"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ),
    },
    {
      tab: "stats",
      label: "Thống kê",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <rect x="4" y="12" width="4" height="8" rx="1" fill="currentColor" />
          <rect x="10" y="7" width="4" height="13" rx="1" fill="currentColor" />
          <rect x="16" y="14" width="4" height="6" rx="1" fill="currentColor" />
        </svg>
      ),
    },
    {
      tab: "overview",
      label: "Tổng quan",
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 21C12 21 19 14.5 19 9.5C19 5.9 15.9 3 12 3C8.1 3 5 5.9 5 9.5C5 14.5 12 21 12 21Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="9.5" r="2.4" fill="currentColor" />
        </svg>
      ),
    },
  ];

export default function Sidebar({
  tab,
  onTabChange,
  isAdmin,
  name,
  loggingOut,
  onLogout,
}: {
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  isAdmin: boolean;
  name: string;
  loggingOut: boolean;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const items = isAdmin
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) => item.tab !== "overview");
  const initial = isAdmin ? "QT" : name.trim().charAt(0).toUpperCase() || "Q";

  function go(nextTab: DashboardTab) {
    onTabChange(nextTab);
    setOpen(false);
  }

  return (
    <>
      <div className="topbar no-print">
        <button
          className="topbar-btn"
          type="button"
          aria-label="Mở menu"
          onClick={() => setOpen(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 6H20"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M4 12H20"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M4 18H20"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <BrandMark />
        <span className="brand-name">Mì Sài Gòn 0đ</span>
      </div>

      <div
        className={`sidebar-overlay no-print ${open ? "open" : ""}`}
        onClick={() => setOpen(false)}
      />

      <nav
        className={`sidebar no-print ${open ? "open" : ""}`}
        aria-label="Điều hướng chính"
      >
        <div className="brand">
          <BrandMark />
          <span className="brand-text">
            <span className="brand-name">Mì Sài Gòn 0đ</span>
            <span className="brand-sub">Quỹ Bông Sen</span>
          </span>
        </div>

        <div className="sidebar-nav">
          {items.map((item) => (
            <button
              key={item.tab}
              type="button"
              className={`navlink ${tab === item.tab ? "active" : ""}`}
              aria-current={tab === item.tab ? "page" : undefined}
              onClick={() => go(item.tab)}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {/* Luon ghim o day sidebar (sidebar cao dung 1 man hinh, khong cuon theo trang). */}
        <div className="profile">
          <span className="avatar" aria-hidden="true">
            {initial}
          </span>
          <span className="profile-text">
            <p
              className="profile-name"
              title={isAdmin ? "Quản trị viên" : name}
            >
              {isAdmin ? "Quản trị viên" : name}
            </p>
            <button
              className="profile-sub"
              type="button"
              onClick={onLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "..." : "Đăng xuất"}
            </button>
          </span>
        </div>
      </nav>
    </>
  );
}
