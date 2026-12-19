import { unstable_cache } from "next/cache";
import { serviceRpc } from "@/lib/supabaseServer";

// So lieu CONG KHAI hien o trang dang nhap (ai mo link cung xem duoc, khong
// can dang nhap): chi gom theo tinh -- so diem ban dang hoat dong + tong suat
// tu khi thanh lap. KHONG co tien, ten/ma diem ban, thanh vien hay SDT (xem
// public.public_overview() trong migration 20261219000000).
//
// Khong mo API public nao: trang dang nhap (server component) goi thang ham
// nay tren server. Ket qua duoc cache 5 phut tren server, nen moi luot mo trang
// khong ban truy van vao DB -- tranh bi spam lam cham database.
export type PublicOverview = {
  provinces: { province: string; locations: number; portions: number }[];
  total_portions: number;
  active_locations: number;
  since: string | null;
};

// Loi thi nem ra (khong cache ket qua loi 5 phut), wrapper ben duoi bat lai.
const cachedPublicOverview = unstable_cache(
  async (): Promise<PublicOverview> => serviceRpc<PublicOverview>("public_overview", {}),
  ["public-overview-v1"],
  { revalidate: 300 }
);

export async function getPublicOverview(): Promise<PublicOverview | null> {
  try {
    return await cachedPublicOverview();
  } catch (err) {
    console.error("public overview error:", err);
    return null;
  }
}
