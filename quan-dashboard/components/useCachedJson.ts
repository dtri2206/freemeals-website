"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Hook tai JSON cho cac panel dashboard:
 *  - Huy (abort) request cu khi doi tham so / unmount -> khong bao gio hien
 *    ket qua "lac hau" khi bam 7 -> 30 -> 90 lien tuc.
 *  - Cache trong bo nho theo URL (~60s): doi lai tham so da xem -> hien ngay,
 *    roi lam moi ngam (stale-while-revalidate).
 *  - Giu du lieu cu trong luc tai du lieu moi (panel tu lam mo bang `stale`),
 *    khong bao gio xoa trang trang.
 *  - pollMs: tu lam moi dinh ky, KHONG chong request (dang tai thi bo qua nhip),
 *    bo qua khi tab trinh duyet dang an.
 */

type Envelope = { result?: string; message?: string };
type CacheEntry = { data: unknown; at: number };

const cache = new Map<string, CacheEntry>();

// Khoa cache = "<ma tai khoan>|<url>". Moi quan goi CUNG 1 url (vd. /api/stats?days=7,
// server tu loc theo cookie) nen neu chi dung url lam khoa, nguoi dang nhap sau tren
// cung trinh duyet co the thay so lieu cua tai khoan truoc. Doi tai khoan -> xoa sach.
let scope = "";
export function setJsonCacheScope(accountCode: string) {
  if (scope !== accountCode) cache.clear();
  scope = accountCode;
}
export function clearJsonCache() {
  cache.clear();
}

// Xoa cache khi khong con panel nao dung (vd. dang xuat -> trang dang nhap),
// de nguoi dang nhap sau tren cung may khong thoang thay so lieu cua quan khac.
// Doi tab chi unmount/mount trong cung 1 commit nen setTimeout(0) bi huy kip.
let consumers = 0;
let clearTimer: ReturnType<typeof setTimeout> | undefined;
function retain() {
  consumers += 1;
  clearTimeout(clearTimer);
}
function release() {
  consumers -= 1;
  if (consumers <= 0) {
    consumers = 0;
    clearTimer = setTimeout(() => cache.clear(), 0);
  }
}

function readCache<T>(url: string, ttlMs: number): T | null {
  const key = `${scope}|${url}`;
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > ttlMs) {
    cache.delete(key);
    return null;
  }
  return hit.data as T;
}

type Mode = "foreground" | "background";

export type CachedJson<T> = {
  /** Du lieu dang hien (co the la cua tham so truoc neu `stale`). */
  data: T | null;
  /** Du lieu dang hien KHONG khop tham so hien tai (dang cho request moi) -> lam mo. */
  stale: boolean;
  /** Co request dang chay ma nguoi dung dang cho (doi tham so / bam Lam moi) -> hien spinner. */
  busy: boolean;
  error: string;
  /** Lam moi thu cong (hien spinner). */
  reload: () => void;
};

export function useCachedJson<T>(
  /** null = tat (vd. khong phai admin). URL cung chinh la khoa cache. */
  url: string | null,
  {
    ttlMs = 60_000,
    pollMs,
    errorMessage = "Không tải được số liệu.",
    offlineMessage = "Mất kết nối, vui lòng thử lại.",
  }: { ttlMs?: number; pollMs?: number; errorMessage?: string; offlineMessage?: string } = {}
): CachedJson<T> {
  const [entry, setEntry] = useState<{ key: string; data: T } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ctrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    retain();
    return release;
  }, []);

  const load = useCallback(
    async (mode: Mode) => {
      if (!url) return;
      ctrlRef.current?.abort();
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      if (mode === "foreground") setBusy(true);
      try {
        const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
        const json = (await res.json()) as T & Envelope;
        if (ctrl.signal.aborted) return;
        if (json.result === "success") {
          cache.set(`${scope}|${url}`, { data: json, at: Date.now() });
          setEntry({ key: url, data: json });
          setError("");
        } else {
          setError(json.message || errorMessage);
        }
      } catch {
        // AbortError (doi tham so / unmount) -> lam ngo, request moi se cap nhat.
        if (ctrl.signal.aborted) return;
        setError(offlineMessage);
      } finally {
        if (ctrlRef.current === ctrl) {
          ctrlRef.current = null;
          setBusy(false);
        }
      }
    },
    [url, errorMessage, offlineMessage]
  );

  useEffect(() => {
    if (!url) return;
    const hit = readCache<T>(url, ttlMs);
    if (hit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEntry({ key: url, data: hit });
    }
    load(hit ? "background" : "foreground");

    let interval: ReturnType<typeof setInterval> | undefined;
    if (pollMs) {
      interval = setInterval(() => {
        if (ctrlRef.current || document.hidden) return; // khong chong request
        load("background");
      }, pollMs);
    }
    return () => {
      clearInterval(interval);
      ctrlRef.current?.abort();
      ctrlRef.current = null;
    };
  }, [url, ttlMs, pollMs, load]);

  const reload = useCallback(() => {
    load("foreground");
  }, [load]);

  return {
    data: entry?.data ?? null,
    stale: !!entry && entry.key !== url,
    busy,
    error,
    reload,
  };
}
