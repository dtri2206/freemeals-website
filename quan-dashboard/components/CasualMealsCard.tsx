"use client";

// TAM THOI (khuyen mai dang ky) -- bang suat an vang lai rieng, hien duoi
// cung danh sach Theo doi theo ngay. Xoa file nay + app/api/casual/route.ts + phan
// goi no trong TrackingPanel.tsx khi het dot khuyen mai.
import { useCallback, useEffect, useRef, useState } from "react";

type CasualRow = {
  full_name: string;
  phone: string | null;
  registered_at: string;
  location_name?: string | null;
};

const POLL_MS = 8000;

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

export default function CasualMealsCard({
  onCountChange,
  isAdmin,
  locationFilter,
  date,
}: {
  onCountChange?: (count: number) => void;
  isAdmin?: boolean;
  locationFilter?: string;
  /** "yyyy-MM-dd"; bo trong = hom nay. */
  date?: string;
}) {
  const [rows, setRows] = useState<CasualRow[] | null>(null);
  const fetchingRef = useRef(false);

  const refresh = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const params = new URLSearchParams();
      if (isAdmin && locationFilter) params.set("location", locationFilter);
      if (date) params.set("date", date);
      const qs = params.toString();
      const url = qs ? `/api/casual?${qs}` : "/api/casual";
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();
      if (data.result === "success") {
        setRows(data.rows);
        onCountChange?.(data.rows.length);
      }
    } catch {
      // Lam ngang - khong chan hien thi phan suat an member neu loi.
    } finally {
      fetchingRef.current = false;
    }
  }, [onCountChange, isAdmin, locationFilter, date]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const interval = setInterval(refresh, POLL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  if (!rows || rows.length === 0) return null;

  return (
    <div className="card">
      <div className="card-top">
        <p className="card-title">Suất ăn vãng lai — khách mới đăng ký</p>
        <span className="card-tag mono">{rows.length} suất</span>
      </div>
      {rows.map((row, i) => (
        <div key={i} className="act-row">
          <span>
            <p className="act-name">{row.full_name}</p>
            <p className="act-sub mono">
              {row.phone ?? ""}
              {isAdmin && row.location_name ? ` · ${row.location_name}` : ""}
            </p>
          </span>
          <span className="act-right">
            <p className="act-time mono">{formatTime(row.registered_at)}</p>
          </span>
        </div>
      ))}
    </div>
  );
}
