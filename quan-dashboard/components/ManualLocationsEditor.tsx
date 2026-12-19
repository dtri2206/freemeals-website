"use client";

import { useEffect, useState } from "react";
import { VN_PROVINCES } from "@/lib/provinces";

type ManualRow = {
  id: number;
  name: string;
  province: string;
  portions: number;
  unit_price_vnd: number;
  note: string | null;
};

type Draft = { name: string; province: string; portions: string; unitPriceVnd: string; note: string };

const EMPTY: Draft = { name: "", province: "", portions: "", unitPriceVnd: "", note: "" };

function formatVnd(n: number) {
  return n.toLocaleString("vi-VN") + "đ";
}

function toDraft(r: ManualRow): Draft {
  return {
    name: r.name,
    province: r.province,
    portions: String(r.portions),
    unitPriceVnd: String(r.unit_price_vnd),
    note: r.note ?? "",
  };
}

/** Chi giu chu so -- go "25.000" hay "25,000" van thanh 25000. */
function digits(v: string) {
  return v.replace(/\D/g, "").slice(0, 8);
}

/**
 * Nhap tay so suat + don gia cua diem ban da ngung hop tac (da xoa khoi Google
 * Sheet) ma he thong khong co du lieu quet QR, de tong tien tu khi thanh lap
 * van dung. Luu vao Supabase qua /api/manual-locations (chi admin).
 */
export default function ManualLocationsEditor({
  defaultUnitPriceVnd,
  onSaved,
}: {
  defaultUnitPriceVnd: number;
  onSaved: () => void;
}) {
  const [rows, setRows] = useState<ManualRow[] | null>(null);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/manual-locations", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.result === "success") setRows(data.rows);
        else setError(data.message || "Không tải được danh sách.");
      })
      .catch(() => setError("Mất kết nối, vui lòng thử lại."));
  }, []);

  function startNew() {
    setEditingId("new");
    setDraft({ ...EMPTY, unitPriceVnd: defaultUnitPriceVnd ? String(defaultUnitPriceVnd) : "" });
    setError("");
  }

  function startEdit(r: ManualRow) {
    setEditingId(r.id);
    setDraft(toDraft(r));
    setConfirmDeleteId(null);
    setError("");
  }

  async function save() {
    if (!draft.name.trim()) return setError("Vui lòng nhập tên điểm bán.");
    if (!draft.province) return setError("Vui lòng chọn tỉnh/thành.");
    if (draft.portions === "") return setError("Vui lòng nhập số suất.");
    if (draft.unitPriceVnd === "") return setError("Vui lòng nhập đơn giá.");
    setSaving(true);
    setError("");
    const isNew = editingId === "new";
    try {
      const res = await fetch("/api/manual-locations", {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isNew ? {} : { id: editingId }),
          name: draft.name,
          province: draft.province,
          portions: Number(draft.portions),
          unitPriceVnd: Number(draft.unitPriceVnd),
          note: draft.note,
        }),
      });
      const data = await res.json();
      if (data.result !== "success") return setError(data.message || "Không lưu được.");
      setRows((prev) =>
        isNew ? [...(prev ?? []), data.row] : (prev ?? []).map((r) => (r.id === data.row.id ? data.row : r))
      );
      setEditingId(null);
      onSaved();
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/manual-locations?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.result !== "success") return setError(data.message || "Không xóa được.");
      setRows((prev) => (prev ?? []).filter((r) => r.id !== id));
      setConfirmDeleteId(null);
      onSaved();
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  const draftAmount =
    draft.portions !== "" && draft.unitPriceVnd !== "" ? Number(draft.portions) * Number(draft.unitPriceVnd) : null;

  const form = (
    <div className="manual-form">
      <label className="manual-field manual-field-wide">
        <span>Tên điểm bán</span>
        <input
          value={draft.name}
          maxLength={200}
          placeholder="VD: 145 Ông Ích Đường, Đà Nẵng"
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
        />
      </label>
      <label className="manual-field">
        <span>Tỉnh/thành</span>
        <select value={draft.province} onChange={(e) => setDraft((d) => ({ ...d, province: e.target.value }))}>
          <option value="">Chọn tỉnh…</option>
          {VN_PROVINCES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </label>
      <label className="manual-field">
        <span>Số suất đã bán</span>
        <input
          inputMode="numeric"
          value={draft.portions}
          placeholder="0"
          onChange={(e) => setDraft((d) => ({ ...d, portions: digits(e.target.value) }))}
        />
      </label>
      <label className="manual-field">
        <span>Đơn giá (đ/suất)</span>
        <input
          inputMode="numeric"
          value={draft.unitPriceVnd}
          placeholder="0"
          onChange={(e) => setDraft((d) => ({ ...d, unitPriceVnd: digits(e.target.value) }))}
        />
      </label>
      <label className="manual-field manual-field-wide">
        <span>Ghi chú (không bắt buộc)</span>
        <input
          value={draft.note}
          maxLength={500}
          placeholder="VD: hoạt động 10/2026 – 11/2026"
          onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
        />
      </label>
      <div className="manual-actions">
        <span className="manual-amount">
          Thành tiền: <strong className="mono">{draftAmount === null ? "—" : formatVnd(draftAmount)}</strong>
        </span>
        <button type="button" className="btn-ghost" onClick={() => setEditingId(null)} disabled={saving}>
          Hủy
        </button>
        <button type="button" className="btn-primary" onClick={save} disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu"}
        </button>
      </div>
    </div>
  );

  const total = (rows ?? []).reduce(
    (acc, r) => ({ portions: acc.portions + r.portions, amount: acc.amount + r.portions * r.unit_price_vnd }),
    { portions: 0, amount: 0 }
  );

  return (
    <div>
      <p className="anomaly-note">
        Dùng cho điểm bán đã ngừng hợp tác (đã xóa khỏi Google Sheet) mà hệ thống <strong>không có</strong> dữ liệu quét
        QR, ví dụ điểm hoạt động trước khi dùng mã QR. Số ở đây được cộng vào tổng suất và tổng tiền “từ khi thành lập”
        và hiện trên bản đồ. Điểm đã ngừng nhưng có dữ liệu quét QR vẫn được tính tự động, không cần nhập lại (nhập lại
        sẽ bị tính 2 lần).
      </p>
      {error && (
        <p className="login-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </p>
      )}
      {!rows ? (
        <p className="loc-empty">Đang tải...</p>
      ) : (
        <>
          {rows.length === 0 && editingId !== "new" && <p className="loc-empty">Chưa có điểm nào được nhập.</p>}
          {rows.length > 0 && (
            <div className="loc-scroll" style={{ maxHeight: "none" }}>
              <table className="loc-table">
                <thead>
                  <tr>
                    <th>Điểm bán</th>
                    <th className="num">Suất</th>
                    <th className="num col-exp">Đơn giá</th>
                    <th className="num">Thành tiền</th>
                    <th className="num" aria-label="Thao tác" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) =>
                    editingId === r.id ? (
                      <tr key={r.id}>
                        <td colSpan={5}>{form}</td>
                      </tr>
                    ) : (
                      <tr key={r.id}>
                        <td>
                          <span className="loc-name">{r.name}</span>
                          <span className="loc-sub">
                            {r.province}
                            {r.note ? ` · ${r.note}` : ""}
                          </span>
                        </td>
                        <td className="num mono strong">{r.portions.toLocaleString("vi-VN")}</td>
                        <td className="num mono col-exp">{formatVnd(r.unit_price_vnd)}</td>
                        <td className="num mono">{formatVnd(r.portions * r.unit_price_vnd)}</td>
                        <td className="num manual-row-actions">
                          {confirmDeleteId === r.id ? (
                            <>
                              <button type="button" className="link-danger" onClick={() => remove(r.id)} disabled={saving}>
                                Xóa thật
                              </button>
                              <button type="button" className="link-muted" onClick={() => setConfirmDeleteId(null)}>
                                Không
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="link-muted" onClick={() => startEdit(r)}>
                                Sửa
                              </button>
                              <button type="button" className="link-muted" onClick={() => setConfirmDeleteId(r.id)}>
                                Xóa
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
                {rows.length > 1 && (
                  <tfoot>
                    <tr>
                      <td>Tổng {rows.length} điểm</td>
                      <td className="num mono strong">{total.portions.toLocaleString("vi-VN")}</td>
                      <td className="col-exp" />
                      <td className="num mono strong">{formatVnd(total.amount)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
          {editingId === "new" ? (
            form
          ) : (
            <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={startNew}>
              + Thêm điểm đã ngừng
            </button>
          )}
        </>
      )}
    </div>
  );
}
