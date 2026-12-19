"use client";

import { useEffect, useState } from "react";

type LocationPriceRow = {
  code: string;
  name: string;
  meal_unit_price_vnd: number | null;
  is_active?: boolean;
};

export default function LocationPriceEditor({
  defaultUnitPriceVnd,
  onSaved,
}: {
  defaultUnitPriceVnd: number;
  onSaved: () => void;
}) {
  const [locations, setLocations] = useState<LocationPriceRow[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/locations?all=1", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.result === "success") {
          setLocations(data.locations);
          setDrafts(
            Object.fromEntries(
              (data.locations as LocationPriceRow[]).map((l) => [
                l.code,
                l.meal_unit_price_vnd === null ? "" : String(l.meal_unit_price_vnd),
              ])
            )
          );
        } else {
          setError(data.message || "Không tải được danh sách quán.");
        }
      })
      .catch(() => setError("Mất kết nối, vui lòng thử lại."));
  }, []);

  const save = async (code: string) => {
    const raw = drafts[code]?.trim() ?? "";
    const value = raw === "" ? null : Number(raw);
    if (value !== null && (!Number.isInteger(value) || value < 0)) {
      setError("Đơn giá phải là số nguyên không âm, hoặc để trống để dùng giá mặc định.");
      return;
    }
    setSavingCode(code);
    setError("");
    try {
      const res = await fetch("/api/locations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, mealUnitPriceVnd: value }),
      });
      const data = await res.json();
      if (data.result === "success") {
        setLocations((prev) =>
          prev ? prev.map((l) => (l.code === code ? { ...l, ...data.location } : l)) : prev
        );
        onSaved();
      } else {
        setError(data.message || "Không lưu được đơn giá.");
      }
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <div>
      <p className="text-sm text-[var(--color-text-muted)] mb-3">
        Để trống để dùng giá mặc định toàn quỹ ({defaultUnitPriceVnd.toLocaleString("vi-VN")}đ/suất).
      </p>
      {error && <p className="text-[var(--color-error)] text-sm mb-3">{error}</p>}
      {!locations ? (
        <p className="text-center text-[var(--color-text-muted)] py-4">Đang tải...</p>
      ) : (
        <div className="divide-y divide-[var(--color-border)]">
          {locations.map((loc) => (
            <div key={loc.code} className="py-3 flex items-center gap-3">
              <div className="flex-1 font-semibold">
                {loc.name}
                {loc.is_active === false && <span className="loc-badge">Đã ngừng</span>}
              </div>
              <input
                type="number"
                min={0}
                step={1}
                placeholder="mặc định"
                value={drafts[loc.code] ?? ""}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                className="w-28 px-2 py-1.5 border-2 border-[var(--color-border)] rounded-lg text-right"
              />
              <span className="text-sm text-[var(--color-text-muted)]">đ</span>
              <button
                onClick={() => save(loc.code)}
                disabled={savingCode === loc.code}
                className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-semibold disabled:opacity-50"
              >
                {savingCode === loc.code ? "..." : "Lưu"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
