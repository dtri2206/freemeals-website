"use client";

import { useEffect, useMemo, useState } from "react";
import Dropdown from "@/components/Dropdown";
import { useCachedJson } from "@/components/useCachedJson";

type ReportRow = {
  day: string;
  member_code: string;
  member_name: string;
  portions: number;
  check_in_times: string;
  location_name?: string | null;
};

type LocationOption = { code: string; name: string };

type GeneratedReport = {
  rows: ReportRow[];
  from: string;
  to: string;
  fromTime: string;
  toTime: string;
  /** "" = tat ca quan (admin) / quan cua minh (tai khoan quan). */
  locationCode: string;
  stamp: string;
};

function todayVN(): string {
  // en-CA formats as yyyy-mm-dd, đúng định dạng <input type="date"> cần.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

function vnDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** "23/09/2026 11:05:12, 23/09/2026 18:40:03" -> "11:05, 18:40" */
function timesOnly(checkInTimes: string): string {
  return checkInTimes
    .split(", ")
    .map((t) => (t.split(" ")[1] || "").slice(0, 5))
    .filter(Boolean)
    .join(", ");
}

function csvField(value: string | number): string {
  const s = String(value);
  // Excel coi dấu phẩy/ngoặc kép/xuống dòng là ký tự đặc biệt trong CSV.
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV với BOM UTF-8 ở đầu -- không có BOM thì Excel hiểu sai bảng mã và
 * hiển thị tiếng Việt thành ký tự lỗi. Mở trực tiếp bằng Excel được như
 * một bảng tính bình thường, không cần cài thêm thư viện tạo .xlsx thật
 * (bản .xlsx ngoài npm hiện có lỗ hổng bảo mật chưa được vá).
 */
function downloadReportCsv(
  rows: ReportRow[],
  locationName: string,
  from: string,
  to: string,
  isAdmin: boolean
) {
  const header = isAdmin
    ? ["Ngày", "Quán", "Tên khách", "Mã khách", "Số suất trong ngày", "Giờ quét"]
    : ["Ngày", "Tên khách", "Mã khách", "Số suất trong ngày", "Giờ quét"];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      (isAdmin
        ? [vnDate(r.day), r.location_name ?? "", r.member_name, r.member_code, r.portions, timesOnly(r.check_in_times)]
        : [vnDate(r.day), r.member_name, r.member_code, r.portions, timesOnly(r.check_in_times)]
      )
        .map(csvField)
        .join(",")
    ),
    (isAdmin
      ? ["", "", "", "", "Tổng cộng", rows.reduce((sum, r) => sum + r.portions, 0)]
      : ["", "", "", "Tổng cộng", rows.reduce((sum, r) => sum + r.portions, 0)]
    )
      .map(csvField)
      .join(","),
  ];

  const blob = new Blob(["﻿" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Bao cao ${locationName} ${from}_den_${to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function stampNow(): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

export default function ReportPanel({
  locationName,
  isAdmin,
}: {
  locationName: string;
  isAdmin: boolean;
}) {
  const today = todayVN();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [fromTime, setFromTime] = useState("00:00");
  const [toTime, setToTime] = useState("23:59");
  const [selectedLocation, setSelectedLocation] = useState("");
  // Bao cao giu kem tham so da dung de tao no -> tieu de/CSV luon khop du lieu
  // dang hien, ke ca trong luc bao cao moi dang tai.
  const [report, setReport] = useState<GeneratedReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Tang len de bam "Làm mới" tai lai cung bo loc.
  const [reloadKey, setReloadKey] = useState(0);

  const { data: locData } = useCachedJson<{ locations: LocationOption[] }>(isAdmin ? "/api/locations" : null);
  const locations = locData?.locations ?? null;
  const locationOptions = useMemo(
    () => [
      { value: "", label: "Tất cả quán" },
      ...(locations ?? []).map((l) => ({ value: l.code, label: l.name })),
    ],
    [locations]
  );

  // Tu tao bao cao ngay khi mo tab va moi khi nhap xong ngay/gio/quan (cho
  // 400ms sau lan go cuoi) -- khong can bam nut, bang hien ngay ben duoi.
  useEffect(() => {
    if (!from || !to || !/^\d{2}:\d{2}$/.test(fromTime) || !/^\d{2}:\d{2}$/.test(toTime)) return;
    if (`${from}T${fromTime}` > `${to}T${toTime}`) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError('"Từ" phải trước hoặc bằng "Đến".');
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setError("");
      setLoading(true);
      try {
        const params = new URLSearchParams({ from, to, fromTime, toTime });
        if (isAdmin && selectedLocation) params.set("location", selectedLocation);
        const res = await fetch(`/api/report?${params.toString()}`, { cache: "no-store", signal: ctrl.signal });
        const data = await res.json();
        if (ctrl.signal.aborted) return;
        if (data.result === "success") {
          setReport({
            rows: data.rows,
            from,
            to,
            fromTime,
            toTime,
            locationCode: isAdmin ? selectedLocation : "",
            stamp: stampNow(),
          });
        } else {
          setError(data.message || "Không tạo được báo cáo.");
        }
      } catch {
        if (ctrl.signal.aborted) return; // da co bo loc moi hon
        setError("Không kết nối được, vui lòng thử lại.");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setLoading(false);
    };
  }, [from, to, fromTime, toTime, selectedLocation, isAdmin, reloadKey]);

  const rows = report?.rows ?? null;
  const total = rows?.reduce((sum, r) => sum + r.portions, 0) ?? 0;
  const memberCount = rows ? new Set(rows.map((r) => r.member_code)).size : 0;
  const reportLocationName = !report
    ? ""
    : !isAdmin
      ? locationName
      : report.locationCode
        ? locations?.find((l) => l.code === report.locationCode)?.name ?? report.locationCode
        : "Tất cả quán";

  const inputStyle = { border: "none", background: "none", font: "inherit", fontWeight: 700, color: "var(--ink)" };

  return (
    <div>
      <section className="hero-band no-print" aria-label="Xuất báo cáo">
        <div className="hero-top">
          <div>
            <p className="hero-title">Xuất báo cáo</p>
            <p className="hero-sub">Chọn khoảng ngày giờ — bảng báo cáo hiện ngay bên dưới</p>
          </div>
          <span className="hero-status" role="status" aria-live="polite">
            {loading && (
              <>
                <span className="spinner" aria-hidden="true" />
                Đang tải…
              </>
            )}
          </span>
        </div>

        <div className="hero-row" style={{ gridTemplateColumns: "1fr" }}>
          <div className="glass-hero filter-row">
            <label className="pill-select report-field">
              Từ ngày
              <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={inputStyle} />
            </label>
            <label className="pill-select report-field">
              Đến ngày
              <input
                type="date"
                value={to}
                min={from}
                max={today}
                onChange={(e) => setTo(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label className="pill-select report-field">
              Từ giờ
              <input type="time" value={fromTime} onChange={(e) => setFromTime(e.target.value)} style={inputStyle} />
            </label>
            <label className="pill-select report-field">
              Đến giờ
              <input type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} style={inputStyle} />
            </label>
            {isAdmin && (
              <Dropdown
                value={selectedLocation}
                options={locationOptions}
                onChange={setSelectedLocation}
                ariaLabel="Chọn quán"
                prefix="Quán"
                variant="light"
              />
            )}
          </div>
        </div>
      </section>

      {error && <p className="text-[var(--color-error)] text-sm mt-3">{error}</p>}

      {!report && !error && (
        <p className="text-center text-[var(--color-text-muted)] py-8">Đang tạo báo cáo...</p>
      )}

      {report && rows && (
        <div className="no-print report-actions">
          <button type="button" className="report-btn" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}>
            ⟳ Làm mới
          </button>
          <span className="filter-spacer" />
          <button type="button" className="report-btn" onClick={() => window.print()} disabled={rows.length === 0}>
            In báo cáo
          </button>
          <button
            type="button"
            className="report-btn report-btn-primary"
            onClick={() => downloadReportCsv(rows, reportLocationName, report.from, report.to, isAdmin)}
            disabled={rows.length === 0}
          >
            Xuất Excel
          </button>
        </div>
      )}

      {report && rows && (
        <article
          className={`card print-area report-sheet ${loading ? "is-stale" : ""}`}
          aria-busy={loading}
          style={{ marginTop: 12 }}
        >
          <h3 className="report-title">Báo cáo suất ăn — {reportLocationName}</h3>
          <p className="report-meta">
            Từ {report.fromTime} {vnDate(report.from)} đến {report.toTime} {vnDate(report.to)} · Xuất lúc {report.stamp}
          </p>
          {rows.length > 0 && (
            <p className="report-meta">
              <strong>{total.toLocaleString("vi-VN")}</strong> suất · <strong>{memberCount}</strong> khách ·{" "}
              {rows.length} dòng
            </p>
          )}

          {rows.length === 0 ? (
            <p className="text-center text-[var(--color-text-muted)] py-8">
              Không có suất ăn nào trong khoảng thời gian này.
            </p>
          ) : (
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    {isAdmin && <th>Quán</th>}
                    <th>Tên khách</th>
                    <th>Mã khách</th>
                    <th className="num">Số suất</th>
                    <th>Giờ quét</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={`${r.day}-${r.member_code}-${i}`}>
                      <td className="nowrap">{vnDate(r.day)}</td>
                      {isAdmin && <td className="nowrap">{r.location_name ?? ""}</td>}
                      <td>{r.member_name}</td>
                      <td className="nowrap mono">{r.member_code}</td>
                      <td className="num">{r.portions}</td>
                      <td className="nowrap">{timesOnly(r.check_in_times)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={isAdmin ? 4 : 3} className="num">
                      Tổng cộng
                    </td>
                    <td className="num">{total.toLocaleString("vi-VN")}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </article>
      )}
    </div>
  );
}
