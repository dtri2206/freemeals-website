// Chi admin dung: danh sach ma quan + ten quan de hien o o chon "Theo doi
// theo ngay, theo tung quan" (GET), va cho admin nhap gia tien/suat rieng cho
// tung diem ban (PATCH, dung cho tab "Tong quan"). Quan thuong khong goi API nay.
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serviceSelect, servicePatch } from "@/lib/supabaseServer";

type LocationRow = {
  code: string;
  name: string;
  meal_unit_price_vnd: number | null;
};

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ result: "error", message: "Chưa đăng nhập." }, { status: 401 });
  }
  if (!session.isAdmin) {
    return NextResponse.json({ result: "error", message: "Không có quyền." }, { status: 403 });
  }

  // ?all=1 (o nhap don gia, tab Tong quan): them ca diem DA NGUNG (is_active=false)
  // de admin van dat duoc gia cho phan suat da quet truoc khi ngung hop tac.
  const includeInactive = new URL(request.url).searchParams.get("all") === "1";
  try {
    const rows = await serviceSelect<LocationRow[]>(
      "locations",
      includeInactive
        ? "select=code,name,meal_unit_price_vnd,is_active&order=is_active.desc,name.asc"
        : "select=code,name,meal_unit_price_vnd&is_active=eq.true&order=name.asc"
    );
    return NextResponse.json({ result: "success", locations: rows });
  } catch (err) {
    console.error("locations list error:", err);
    return NextResponse.json(
      { result: "error", message: "Không tải được danh sách quán, vui lòng thử lại." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ result: "error", message: "Chưa đăng nhập." }, { status: 401 });
  }
  if (!session.isAdmin) {
    return NextResponse.json({ result: "error", message: "Không có quyền." }, { status: 403 });
  }

  let body: { code?: unknown; mealUnitPriceVnd?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ result: "error", message: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code) {
    return NextResponse.json({ result: "error", message: "Thiếu mã quán." }, { status: 400 });
  }

  const rawPrice = body.mealUnitPriceVnd;
  let price: number | null;
  if (rawPrice === null || rawPrice === "") {
    price = null;
  } else if (typeof rawPrice === "number" && Number.isInteger(rawPrice) && rawPrice >= 0) {
    price = rawPrice;
  } else {
    return NextResponse.json(
      { result: "error", message: "Đơn giá phải là số nguyên không âm, hoặc để trống để dùng giá mặc định." },
      { status: 400 }
    );
  }

  try {
    const rows = await servicePatch<LocationRow[]>(
      "locations",
      `code=eq.${encodeURIComponent(code)}&select=code,name,meal_unit_price_vnd`,
      { meal_unit_price_vnd: price }
    );
    if (rows.length === 0) {
      return NextResponse.json({ result: "error", message: "Không tìm thấy quán." }, { status: 404 });
    }
    return NextResponse.json({ result: "success", location: rows[0] });
  } catch (err) {
    console.error("locations price update error:", err);
    return NextResponse.json(
      { result: "error", message: "Không lưu được đơn giá, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
