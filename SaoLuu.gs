/* ============================================================
 * SAO LUU HANG DEM: Supabase -> Google Drive (CSV)
 * ------------------------------------------------------------
 * Supabase dang o goi Free: KHONG co backup tu dong. Lich su quet suat an
 * (meal_log) chi nam tren Supabase, khong co trong Sheet. File nay moi dem
 * xuat cac bang quan trong ra CSV vao Google Drive cua chu Sheet:
 *
 *   Drive / "Mì Sài Gòn - Sao lưu Supabase" / 2026-12-24 / meal_log.csv ...
 *
 * Giu 30 ban gan nhat; ban cu hon bi chuyen vao Thung rac (con khoi phuc
 * duoc 30 ngay trong Thung rac cua Drive).
 *
 * Dung chung supabaseFetch_() trong Code.gs (google-apps-script.gs).
 *
 * Cai dat 1 lan:
 *   1. Chay backupSupabaseToDrive() bang tay -> cap quyen Drive, kiem tra
 *      thu muc moi tren Drive.
 *   2. Chay setupBackupTrigger() -> tu chay moi dem khoang 2-3 gio sang.
 * Neu loi, Google tu gui email bao loi trigger cho chu script.
 *
 * Khong xuat mat khau: bang locations bo cot password/password_hash,
 * khong xuat admin_accounts.
 * ============================================================ */

var BACKUP_ROOT_FOLDER = "Mì Sài Gòn - Sao lưu Supabase";
var BACKUP_KEEP_DAYS = 30;
var BACKUP_PAGE_SIZE = 1000; // PostgREST tra toi da 1000 dong/lan

// bang -> { select: cot can lay, order: khoa sap xep on dinh de chia trang }
var BACKUP_TABLES = {
  meal_log: { select: "*", order: "id.asc" },
  members: { select: "*", order: "code.asc" },
  casual_meal_signups: { select: "*", order: "signup_key.asc" },
  locations: {
    select: "code,name,province,is_active,monthly_limit,meal_unit_price_vnd,signup_qr_url,created_at",
    order: "code.asc"
  },
  manual_location_totals: { select: "*", order: "id.asc" }
};

function backupSupabaseToDrive() {
  var stamp = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  var root = getOrCreateFolder_(DriveApp.getRootFolder(), BACKUP_ROOT_FOLDER);
  // Chay lai trong cung ngay -> ghi de thu muc cua ngay do.
  var existing = root.getFoldersByName(stamp);
  while (existing.hasNext()) existing.next().setTrashed(true);
  var folder = root.createFolder(stamp);

  var summary = { folder: stamp, tables: {} };
  Object.keys(BACKUP_TABLES).forEach(function (table) {
    var rows = fetchAllRows_(table, BACKUP_TABLES[table]);
    folder.createFile(table + ".csv", toCsv_(rows), MimeType.CSV);
    summary.tables[table] = rows.length;
  });

  // Kiem tra nhanh: meal_log rong la bat thuong -> bao loi de Google gui email.
  if (!summary.tables.meal_log) {
    throw new Error("Sao luu: meal_log rong -- kiem tra Supabase ngay. " + JSON.stringify(summary));
  }

  summary.trashedOld = pruneOldBackups_(root);
  Logger.log(JSON.stringify(summary, null, 2));
  return summary;
}

function fetchAllRows_(table, cfg) {
  var all = [];
  for (var offset = 0; ; offset += BACKUP_PAGE_SIZE) {
    var page = supabaseFetch_(
      "GET",
      "/rest/v1/" + table + "?select=" + cfg.select + "&order=" + cfg.order +
        "&limit=" + BACKUP_PAGE_SIZE + "&offset=" + offset
    ) || [];
    all = all.concat(page);
    if (page.length < BACKUP_PAGE_SIZE) break;
  }
  return all;
}

function toCsv_(rows) {
  if (!rows.length) return "";
  var cols = Object.keys(rows[0]);
  var esc = function (v) {
    if (v === null || v === undefined) return "";
    var s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  var lines = [cols.join(",")];
  rows.forEach(function (r) {
    lines.push(cols.map(function (c) { return esc(r[c]); }).join(","));
  });
  // BOM de Excel mo dung tieng Viet.
  return "﻿" + lines.join("\r\n");
}

function getOrCreateFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/** Giu BACKUP_KEEP_DAYS thu muc moi nhat (ten yyyy-MM-dd), cu hon -> Thung rac. */
function pruneOldBackups_(root) {
  var names = [];
  var it = root.getFolders();
  while (it.hasNext()) {
    var f = it.next();
    if (/^\d{4}-\d{2}-\d{2}$/.test(f.getName())) names.push({ name: f.getName(), folder: f });
  }
  names.sort(function (a, b) { return a.name < b.name ? 1 : -1; });
  var trashed = 0;
  names.slice(BACKUP_KEEP_DAYS).forEach(function (x) {
    x.folder.setTrashed(true);
    trashed++;
  });
  return trashed;
}

/** Chay 1 lan: cai trigger sao luu moi dem (2-3 gio sang theo mui gio cua script). */
function setupBackupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "backupSupabaseToDrive") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("backupSupabaseToDrive").timeBased().everyDays(1).atHour(2).create();
  return "Da cai trigger sao luu Supabase moi dem.";
}
