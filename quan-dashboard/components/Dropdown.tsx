"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

/**
 * O chon tuy bien thay cho <select> mac dinh cua he dieu hanh.
 *
 * Popover duoc render qua portal vao <body> voi position: fixed, vi
 * .hero-band co overflow: hidden (se cat mat danh sach neu dat ben trong).
 * Vi tri duoc tinh lai khi cuon/doi kich thuoc va luon bi kep trong viewport.
 */

export type DropdownOption<V extends string | number> = { value: V; label: string };

const FILTER_THRESHOLD = 8;
const EDGE = 8; // khoang cach toi thieu toi mep man hinh
const GAP = 6; // khoang cach trigger -> popover

/** Bo dau tieng Viet de loc: "Đà Nẵng" -> "da nang". */
function fold(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

type Placement = {
  left: number;
  top?: number;
  bottom?: number;
  width?: number;
  minWidth: number;
  maxWidth: number;
  listMaxHeight: number;
  above: boolean;
};

export default function Dropdown<V extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  variant = "onDark",
  prefix,
  className,
}: {
  value: V;
  options: DropdownOption<V>[];
  onChange: (value: V) => void;
  ariaLabel: string;
  /** onDark: tren nen xanh dam (hero band). light: tren the trang. */
  variant?: "onDark" | "light";
  /** Nhan nho dung truoc gia tri, vd. "Quán". */
  prefix?: string;
  className?: string;
}) {
  const baseId = useId();
  const listId = `${baseId}-list`;
  const optionId = (i: number) => `${baseId}-opt-${i}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const needsFocusRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<Placement | null>(null);

  const filterable = options.length > FILTER_THRESHOLD;
  const selected = options.find((o) => o.value === value);

  const folded = useMemo(() => options.map((o) => fold(o.label)), [options]);
  const filtered = useMemo(() => {
    const q = fold(query);
    if (!q) return options;
    return options.filter((_, i) => folded[i].includes(q));
  }, [options, folded, query]);

  const openList = useCallback(() => {
    const idx = options.findIndex((o) => o.value === value);
    setQuery("");
    setActive(Math.max(0, idx));
    setPlace(null);
    needsFocusRef.current = true;
    setOpen(true);
  }, [options, value]);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const choose = useCallback(
    (opt: DropdownOption<V> | undefined) => {
      if (!opt) return;
      if (opt.value !== value) onChange(opt.value);
      close(true);
    },
    [value, onChange, close]
  );

  // ---- Vi tri popover (fixed, kep trong viewport) ----
  const measure = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const r = trigger.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;
    const maxWidth = vw - EDGE * 2;
    const minWidth = Math.min(r.width, maxWidth);
    // Danh sach dai (co o loc) can rong hon de doc duoc dia chi day du.
    const width = filterable ? Math.min(Math.max(r.width, 340), maxWidth) : undefined;
    const popWidth = width ?? Math.min(Math.max(popRef.current?.offsetWidth ?? r.width, minWidth), maxWidth);
    const left = Math.min(Math.max(r.left, EDGE), vw - popWidth - EDGE);

    const filterH = filterable ? 52 : 0;
    const below = vh - r.bottom - GAP - EDGE;
    const aboveSpace = r.top - GAP - EDGE;
    const above = below < 220 && aboveSpace > below;
    const room = (above ? aboveSpace : below) - filterH - 12;
    const listMaxHeight = Math.max(120, Math.min(320, room));

    setPlace({
      left,
      top: above ? undefined : r.bottom + GAP,
      bottom: above ? vh - r.top + GAP : undefined,
      width,
      minWidth,
      maxWidth,
      listMaxHeight,
      above,
    });
  }, [filterable]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    // Do lai sau khi popover co kich thuoc thuc (danh sach khong loc dung width auto).
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const onMove = (e: Event) => {
      // Cuon ben trong danh sach khong can tinh lai vi tri.
      if (e.type === "scroll" && popRef.current?.contains(e.target as Node)) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || popRef.current?.contains(t)) return;
      close(false);
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    window.visualViewport?.addEventListener("resize", onMove);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      window.visualViewport?.removeEventListener("resize", onMove);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, measure, close]);

  // ---- Focus khi mo: o loc (tren may co chuot) hoac listbox (cam ung, tranh bat ban phim ao) ----
  useEffect(() => {
    if (!open || !place || !needsFocusRef.current) return;
    needsFocusRef.current = false;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (filterable && !coarse) filterRef.current?.focus({ preventScroll: true });
    else listRef.current?.focus({ preventScroll: true });
  }, [open, place, filterable]);

  // ---- Cuon option dang active vao tam nhin (chi cuon danh sach, khong cuon trang) ----
  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const el = list?.children[active] as HTMLElement | undefined;
    if (!list || !el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  }, [open, active, place]);

  function onTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      openList();
    }
  }

  function onPopKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const inFilter = e.target === filterRef.current;
    const last = filtered.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(last, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(0, i - 1));
        break;
      case "Home":
        if (inFilter) return; // de Home/End di chuyen con tro trong o loc
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        if (inFilter) return;
        e.preventDefault();
        setActive(Math.max(0, last));
        break;
      case "Enter":
        e.preventDefault();
        choose(filtered[active]);
        break;
      case " ":
        if (inFilter) return; // dau cach go duoc trong o loc
        e.preventDefault();
        choose(filtered[active]);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        close(true);
        break;
      case "Tab":
        // Dua focus ve trigger roi de Tab mac dinh di tiep sang o ke ben.
        close(true);
        break;
    }
  }

  const popStyle: CSSProperties | undefined = place
    ? {
        left: place.left,
        top: place.top,
        bottom: place.bottom,
        width: place.width,
        minWidth: place.minWidth,
        maxWidth: place.maxWidth,
        transformOrigin: place.above ? "bottom left" : "top left",
      }
    : { left: -9999, top: 0, visibility: "hidden" };

  const activeOption = filtered[active];

  return (
    <div ref={rootRef} className={`dd ${className ?? ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`pill-select dd-trigger dd-${variant}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${ariaLabel}: ${selected?.label ?? ""}`}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onTriggerKeyDown}
      >
        {prefix && <span className="dd-prefix">{prefix}</span>}
        <span className="dd-value">{selected?.label ?? "—"}</span>
        <svg className="dd-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5L6 7.5L9 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            className={`dd-pop ${place ? "dd-pop-in" : ""}`}
            style={popStyle}
            onKeyDown={onPopKeyDown}
          >
            {filterable && (
              <div className="dd-filter-wrap">
                <input
                  ref={filterRef}
                  className="dd-filter"
                  type="text"
                  inputMode="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Tìm quán…"
                  aria-label={`Lọc ${ariaLabel.toLowerCase()}`}
                  aria-controls={listId}
                  aria-activedescendant={activeOption ? optionId(active) : undefined}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                />
              </div>
            )}
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              tabIndex={-1}
              aria-activedescendant={activeOption ? optionId(active) : undefined}
              className="dd-list"
              style={{ maxHeight: place?.listMaxHeight ?? 320 }}
            >
              {filtered.map((opt, i) => {
                const isSelected = opt.value === value;
                return (
                  <li
                    key={String(opt.value)}
                    id={optionId(i)}
                    role="option"
                    aria-selected={isSelected}
                    data-active={i === active || undefined}
                    className="dd-option"
                    onPointerMove={() => {
                      if (i !== active) setActive(i);
                    }}
                    onClick={() => choose(opt)}
                  >
                    <span className="dd-option-label">{opt.label}</span>
                    {isSelected && (
                      <svg className="dd-check" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                        <path d="M3 7.2L5.8 10L11 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </li>
                );
              })}
            </ul>
            {filtered.length === 0 && <p className="dd-empty">Không tìm thấy kết quả.</p>}
          </div>,
          document.body
        )}
    </div>
  );
}
