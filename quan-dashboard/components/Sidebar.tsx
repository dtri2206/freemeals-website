"use client";

import { useId, useState } from "react";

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

function BrandMark() {
  // Logo xuat hien 2 lan (topbar mobile + sidebar): id gradient phai rieng,
  // neu trung id thi gradient nam trong ban dang display:none se lam ban kia mat mau.
  const uid = useId().replace(/:/g, "");
  return (
    // Logo hoa sen Quy Bong Sen, ve lai bang vector tu anh goc (anh goc mo,
    // dinh nen) de net o moi kich thuoc. Moi canh: xanh o dinh -> trang o goc.
    <svg className="brand-mark" viewBox="10 25 475 268" aria-hidden="true">
      <defs>
        <linearGradient
          id={`${uid}-g1`}
          gradientUnits="userSpaceOnUse"
          x1="20"
          y1="113"
          x2="210"
          y2="285"
        >
          <stop offset="0" stopColor="#4fa3d8" />
          <stop offset=".55" stopColor="#7cc4e6" />
          <stop offset="1" stopColor="#eef8fd" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g2`}
          gradientUnits="userSpaceOnUse"
          x1="105"
          y1="180"
          x2="205"
          y2="275"
        >
          <stop offset="0" stopColor="#3f9ad6" />
          <stop offset=".6" stopColor="#7cc6e6" />
          <stop offset="1" stopColor="#e6f5fc" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g3`}
          gradientUnits="userSpaceOnUse"
          x1="195"
          y1="35"
          x2="210"
          y2="285"
        >
          <stop offset="0" stopColor="#4ea6dc" />
          <stop offset=".5" stopColor="#8fcfec" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g4`}
          gradientUnits="userSpaceOnUse"
          x1="343"
          y1="47"
          x2="245"
          y2="255"
        >
          <stop offset="0" stopColor="#5fb6e3" />
          <stop offset=".6" stopColor="#a4dbf1" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g5`}
          gradientUnits="userSpaceOnUse"
          x1="318"
          y1="93"
          x2="215"
          y2="282"
        >
          <stop offset="0" stopColor="#3d9bd8" />
          <stop offset=".55" stopColor="#86cbea" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g6`}
          gradientUnits="userSpaceOnUse"
          x1="475"
          y1="72"
          x2="225"
          y2="286"
        >
          <stop offset="0" stopColor="#3f9ed9" />
          <stop offset=".5" stopColor="#78c1e6" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${uid}-g4)`}
        d="M240 262C228 180 262 96 343 47C354 112 330 192 240 262Z"
      />
      <path
        fill={`url(#${uid}-g3)`}
        d="M210 286C174 242 160 152 171 98C176 70 186 48 195 35C228 62 256 100 259 142C263 200 240 250 210 286Z"
      />
      <path
        fill={`url(#${uid}-g6)`}
        d="M211 287C236 196 318 98 475 72C446 128 384 226 211 287Z"
      />
      <path
        fill={`url(#${uid}-g5)`}
        opacity=".92"
        d="M214 283C188 220 220 140 318 93C326 150 300 222 214 283Z"
      />
      <path
        fill={`url(#${uid}-g1)`}
        opacity=".95"
        d="M214 287C140 284 52 212 20 113C92 140 162 164 177 198C190 228 205 260 214 286Z"
      />
      <path
        fill={`url(#${uid}-g2)`}
        d="M206 278C160 266 116 230 101 179C136 172 166 186 181 211C193 233 201 256 206 278Z"
      />
      {/* Lap khe giua cac goc canh (lo ra tren nen toi cua sidebar). */}
      <ellipse cx="213" cy="281" rx="9" ry="5" fill="#f4fbfe" />
    </svg>
  );
}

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
