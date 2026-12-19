// Chi admin: so suat + don gia NHAP TAY cho diem ban da ngung hop tac (da bi
// xoa khoi Google Sheet) ma khong co du lieu quet QR trong he thong, de tong
// tien "tu khi thanh lap" o tab Tong quan van dung. Bang manual_location_totals
// (RLS bat, khong policy) -- chi doc/ghi duoc bang service_role o day.
//   GET                         danh sach
//   POST   {name, province, portions, unitPriceVnd, note?}       them
//   PATCH  {id, name, province, portions, unitPriceVnd, note?}   sua
//   DELETE ?id=123                                              xoa
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serviceDelete, serviceInsert, servicePatch, serviceSelect } from "@/lib/supabaseServer";
import { VN_PROVINCES } from "@/lib/provinces";

const SELECT = "select=id,name,province,portions,unit_price_vnd,note";
const MAX_INT = 10_000_000;

type ManualRow = {
  id: number;
  name: string;
  province: string;
  portions: number;
  unit_price_vnd: number;
  note: string | null;
};

async function requireAdmin() {
  const session = await getSession();
  if (!session) return NextResponse.json({ result: "error", message: "Chưa đăng nhập." }, { status: 401 });
  if (!session.isAdmin) return NextResponse.json({ result: "error", message: "Không có quyền." }, { status: 403 });
  return null;
}

function bad(message: string) {
  return NextResponse.json({ result: "error", message }, { status: 400 });
}

function parseInteger(v: unknown): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_INT ? n : null;
}

/** Kiem tra + chuan hoa du lieu gui len. Tra ve chuoi loi neu khong hop le. */
function parseBody(body: Record<string, unknown>):
  | { ok: true; row: Omit<ManualRow, "id"> }
  | { ok: false; message: string } {
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 200) return { ok: false, message: "Tên điểm bán không được trống (tối đa 200 ký tự)." };

  const province = typeof body.province === "string" ? body.province.trim() : "";
  if (!VN_PROVINCES.includes(province)) return { ok: false, message: "Vui lòng chọn tỉnh/thành trong danh sách." };

  const portions = parseInteger(body.portions);
  if (portions === null) return { ok: false, message: "Số suất phải là số nguyên từ 0 trở lên." };

  const unitPrice = parseInteger(body.unitPriceVnd);
  if (unitPrice === null) return { ok: false, message: "Đơn giá phải là số nguyên từ 0 trở lên." };

  const rawNote = typeof body.note === "string" ? body.note.trim() : "";
  if (rawNote.length > 500) return { ok: false, message: "Ghi chú tối đa 500 ký tự." };

  return { ok: true, row: { name, province, portions, unit_price_vnd: unitPrice, note: rawNote || null } };
}

async function readJson(request: NextRequest): Promise<Record<string, unknown> | null> {
  // Chi nhan JSON: form/text/plain tu trang khac (CSRF) bi tu choi ngay ca khi
  // trinh duyet co gui kem cookie.
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

function serverError(err: unknown, message: string) {
  console.error("manual-locations error:", err);
  return NextResponse.json({ result: "error", message }, { status: 500 });
}

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const rows = await serviceSelect<ManualRow[]>("manual_location_totals", `${SELECT}&order=id.asc&limit=1000`);
    return NextResponse.json({ result: "success", rows });
  } catch (err) {
    return serverError(err, "Không tải được danh sách, vui lòng thử lại.");
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readJson(request);
  if (!body) return bad("Dữ liệu gửi lên không hợp lệ.");
  const parsed = parseBody(body);
  if (!parsed.ok) return bad(parsed.message);
  try {
    const rows = await serviceInsert<ManualRow[]>("manual_location_totals", SELECT, parsed.row);
    return NextResponse.json({ result: "success", row: rows[0] });
  } catch (err) {
    return serverError(err, "Không lưu được, vui lòng thử lại.");
  }
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await readJson(request);
  if (!body) return bad("Dữ liệu gửi lên không hợp lệ.");
  const id = parseInteger(body.id);
  if (!id) return bad("Thiếu mã dòng cần sửa.");
  const parsed = parseBody(body);
  if (!parsed.ok) return bad(parsed.message);
  try {
    const rows = await servicePatch<ManualRow[]>("manual_location_totals", `id=eq.${id}&${SELECT}`, {
      ...parsed.row,
      updated_at: new Date().toISOString(),
    });
    if (rows.length === 0) return NextResponse.json({ result: "error", message: "Không tìm thấy dòng này." }, { status: 404 });
    return NextResponse.json({ result: "success", row: rows[0] });
  } catch (err) {
    return serverError(err, "Không lưu được, vui lòng thử lại.");
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const id = parseInteger(new URL(request.url).searchParams.get("id"));
  if (!id) return bad("Thiếu mã dòng cần xóa.");
  try {
    const rows = await serviceDelete<ManualRow[]>("manual_location_totals", `id=eq.${id}&${SELECT}`);
    if (rows.length === 0) return NextResponse.json({ result: "error", message: "Không tìm thấy dòng này." }, { status: 404 });
    return NextResponse.json({ result: "success" });
  } catch (err) {
    return serverError(err, "Không xóa được, vui lòng thử lại.");
  }
}
