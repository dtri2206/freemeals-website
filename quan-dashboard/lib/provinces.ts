// 63 tinh/thanh (truoc sap nhap 2025) -- khop voi cac vung cua ban do
// @svg-maps/vietnam (so sanh sau khi bo dau, xem normalizeProvince). Dung cho o
// chon tinh khi admin nhap tay diem ban da ngung, de diem do hien dung tren ban do.
export const VN_PROVINCES: string[] = [
  "An Giang", "Bà Rịa - Vũng Tàu", "Bạc Liêu", "Bắc Giang", "Bắc Kạn", "Bắc Ninh", "Bến Tre",
  "Bình Dương", "Bình Định", "Bình Phước", "Bình Thuận", "Cà Mau", "Cao Bằng", "Cần Thơ",
  "Đà Nẵng", "Đắk Lắk", "Đắk Nông", "Đồng Nai", "Đồng Tháp", "Điện Biên", "Gia Lai", "Hà Giang",
  "Hà Nam", "Hà Nội", "Hà Tĩnh", "Hải Dương", "Hải Phòng", "Hậu Giang", "Hòa Bình", "Hồ Chí Minh",
  "Hưng Yên", "Khánh Hòa", "Kiên Giang", "Kon Tum", "Lâm Đồng", "Lạng Sơn", "Lai Châu", "Lào Cai",
  "Long An", "Nam Định", "Ninh Bình", "Ninh Thuận", "Nghệ An", "Phú Thọ", "Phú Yên", "Quảng Bình",
  "Quảng Nam", "Quảng Ngãi", "Quảng Ninh", "Quảng Trị", "Sơn La", "Sóc Trăng", "Tây Ninh",
  "Thanh Hóa", "Thái Bình", "Thái Nguyên", "Thừa Thiên Huế", "Tiền Giang", "Trà Vinh",
  "Tuyên Quang", "Vĩnh Long", "Vĩnh Phúc", "Yên Bái",
].sort((a, b) => a.localeCompare(b, "vi"));

/** "Khánh Hòa" / "Khanh Hoa" / "khanh-hoa" -> "khanhhoa". */
export function normalizeProvince(raw: string): string {
  return raw
    .replace(/đ/gi, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
