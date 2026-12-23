// The thanh vien (bang members, dong bo tu tab "Thanh Vien" cua Google Sheet).

/** The test nam o dau tab "Thanh Vien" (quy xac nhan 23/12/2026) -- khong tinh vao so the. */
export const TEST_MEMBER_CODES = new Set([
  "kh_0001",
  "kh_0002",
  "kh_0003",
  "nt_0004",
  "gl_0005",
  "nc4_0006",
  "kh_0005",
  "SG_006",
]);

/** Moi the duoc 10 suat/thang -- dung cho chi phi du tinh. */
export const CARD_MEALS_PER_MONTH = 10;

// Tien to ma the -> tinh (ten tinh phai trung voi locations.province).
// Ma cu dang "sg_0001", ma moi dang "SG0001": lay 2 chu cai dau, khong phan biet hoa thuong.
const PREFIX_PROVINCE: Record<string, string> = {
  SG: "Hồ Chí Minh",
  GL: "Gia Lai",
  DN: "Đà Nẵng",
  NT: "Khánh Hòa",
};

export function provinceOfMemberCode(code: string): string | null {
  return PREFIX_PROVINCE[code.slice(0, 2).toUpperCase()] ?? null;
}

/** Ma diem "TV..." la tac vien (quy xac nhan 24/12/2026), khong tinh la diem ban. */
export function isTacVienCode(locationCode: string): boolean {
  return /^TV/i.test(locationCode);
}
