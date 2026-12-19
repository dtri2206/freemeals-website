// Mọi gọi tới Supabase từ server Next.js này đi qua 2 đường:
//  - anon key + RPC quan_login(): dùng để verify mã quán + mật khẩu (xem
//    migration quan_login_rpc.sql) — RPC tự rate-limit theo IP, giống checkin().
//  - service_role key (biến môi trường, không bao giờ gửi ra browser): dùng
//    để đọc dữ liệu (theo dõi theo ngày, báo cáo) SAU KHI đã xác thực qua cookie
//    session — luôn tự lọc theo session.code ở phía server, không bao giờ
//    tin mã quán do client gửi lên cho các API này.

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name}.`);
  return value;
}

export function getClientIp(request: Request): string | null {
  // Vercel đặt x-forwarded-for ở edge với IP thật của client ở vị trí đầu
  // tiên; không tin bất kỳ giá trị nào client tự gửi thêm vào vì Vercel
  // ghi đè header này trước khi request tới hàm serverless.
  const header = request.headers.get("x-forwarded-for");
  if (!header) return null;
  const first = header.split(",")[0]?.trim();
  return first || null;
}

type RpcResult<T> = { result: "success"; [key: string]: unknown } & T;
type RpcError = { result: "error"; code: string; message: string };

export async function callAnonRpc<T>(
  fn: string,
  args: Record<string, unknown>,
  clientIp: string | null
): Promise<RpcResult<T> | RpcError> {
  const url = requireEnv("SUPABASE_URL");
  const anonKey = requireEnv("SUPABASE_ANON_KEY");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  };
  if (clientIp) headers["x-forwarded-for"] = clientIp;

  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(args),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`${fn} -> HTTP ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

// Du an Supabase nay gioi han moi response PostgREST toi da 1000 dong (Project
// Settings > API > Max Rows), BAT KE query truyen limit= bao nhieu -- da xac
// nhan truc tiep bang curl. Vi meal_log sap created_at TANG DAN (cu nhat
// truoc), bi cat o dong 1000 nghia la MAT CHINH DU LIEU MOI NHAT (hom nay),
// khong phai du lieu cu -- gay ra bug "hom nay = 0" dù DB that co du lieu.
// Tu phan trang bang Range header o day de moi caller (tracking/stats/report/
// overview/...) tu dong lay DU het du lieu trong limit= ho yeu cau, khong phu
// thuoc vao cai server-side cap nay.
const POSTGREST_PAGE_SIZE = 1000;

async function fetchPostgrestPage(
  url: string,
  serviceKey: string,
  path: string,
  baseQuery: string,
  offset: number,
  pageSize: number,
  withExactCount: boolean
): Promise<{ page: unknown[]; total: number | null }> {
  const res = await fetch(`${url}/rest/v1/${path}?${baseQuery}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Range-Unit": "items",
      Range: `${offset}-${offset + pageSize - 1}`,
      ...(withExactCount ? { Prefer: "count=exact" } : {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`GET ${path} -> HTTP ${res.status}: ${await res.text()}`);
  }
  const page = (await res.json()) as unknown[];
  let total: number | null = null;
  if (withExactCount) {
    const match = res.headers.get("content-range")?.match(/\/(\d+)$/);
    if (match) total = Number(match[1]);
  }
  return { page, total };
}

/** GET qua PostgREST bằng service_role key. query là phần sau "?" (đã encode). */
export async function serviceSelect<T>(path: string, query: string): Promise<T> {
  const url = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const params = new URLSearchParams(query);
  const requestedLimit = Number(params.get("limit")) || Infinity;
  params.delete("limit");
  params.delete("offset");
  const baseQuery = params.toString();

  // Xin tong so dong that (Prefer: count=exact) o trang dau de biet can bao
  // nhieu trang, roi ban SONG SONG cac trang con lai -- thay vi doi tuan tu
  // tung trang 1000 dong mot (cham ro ret voi khung 90 ngay/nhieu du lieu).
  const firstPageSize = Math.min(POSTGREST_PAGE_SIZE, requestedLimit);
  const { page: firstPage, total } = await fetchPostgrestPage(
    url,
    serviceKey,
    path,
    baseQuery,
    0,
    firstPageSize,
    true
  );
  const rows: unknown[] = [...firstPage];

  if (firstPage.length === firstPageSize && total !== null) {
    const cap = Math.min(requestedLimit, total);
    const offsets: number[] = [];
    for (let offset = rows.length; offset < cap; offset += POSTGREST_PAGE_SIZE) {
      offsets.push(offset);
    }
    const restPages = await Promise.all(
      offsets.map((offset) =>
        fetchPostgrestPage(url, serviceKey, path, baseQuery, offset, Math.min(POSTGREST_PAGE_SIZE, cap - offset), false)
      )
    );
    for (const { page } of restPages) rows.push(...page);
  } else if (firstPage.length === firstPageSize && total === null) {
    // Khong lay duoc tong so dong that (hiem) -- phan trang tuan tu de dam
    // bao van lay DU du lieu, cham hon nhung van dung.
    let offset = rows.length;
    for (;;) {
      const remaining = requestedLimit - rows.length;
      if (remaining <= 0) break;
      const pageSize = Math.min(POSTGREST_PAGE_SIZE, remaining);
      const { page } = await fetchPostgrestPage(url, serviceKey, path, baseQuery, offset, pageSize, false);
      rows.push(...page);
      if (page.length < pageSize) break;
      offset += page.length;
    }
  }

  return rows.slice(0, requestedLimit === Infinity ? undefined : requestedLimit) as T;
}

/**
 * Gọi 1 hàm Postgres (RPC) bằng service_role key. Dùng cho các hàm tổng hợp
 * (dashboard_stats, dashboard_overview) chỉ grant cho service_role: Postgres
 * tự gom nhóm và trả về 1 object nhỏ, thay vì kéo hàng nghìn dòng về Node.
 */
export async function serviceRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`RPC ${fn} -> HTTP ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

/** PATCH qua PostgREST bằng service_role key. query là phần sau "?" (đã encode, nên có điều kiện lọc hàng cần sửa). */
export async function servicePatch<T>(
  path: string,
  query: string,
  body: Record<string, unknown>
): Promise<T> {
  const url = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const res = await fetch(`${url}/rest/v1/${path}?${query}`, {
    method: "PATCH",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`PATCH ${path} -> HTTP ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

/** INSERT qua PostgREST bằng service_role key, trả về các dòng vừa tạo. */
export async function serviceInsert<T>(path: string, query: string, body: Record<string, unknown>): Promise<T> {
  const url = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const res = await fetch(`${url}/rest/v1/${path}${query ? `?${query}` : ""}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`POST ${path} -> HTTP ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

/** DELETE qua PostgREST bằng service_role key. query BẮT BUỘC có điều kiện lọc (vd id=eq.5), trả về các dòng đã xóa. */
export async function serviceDelete<T>(path: string, query: string): Promise<T> {
  if (!query.includes("=")) throw new Error("serviceDelete cần điều kiện lọc.");
  const url = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const res = await fetch(`${url}/rest/v1/${path}?${query}`, {
    method: "DELETE",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Prefer: "return=representation",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`DELETE ${path} -> HTTP ${res.status}: ${await res.text()}`);
  }
  return res.json();
}
