"use client";
import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

// Reorderable card grid: mouse drag (after 5 px), touch long press (260 ms),
// keyboard (Space/Enter to pick up and drop, arrows to move, Esc to cancel),
// FLIP animation, edge auto-scroll inside the nearest scroll container, and
// RTL-aware arrow keys. The same interaction model as Collections ordering.
export type SortableDrag = {
  id: string;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
};

export function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (
      /(auto|scroll)/.test(overflowY) &&
      node.scrollHeight > node.clientHeight
    )
      return node;
  }
  return null;
}

export function useSortableGrid({
  ids,
  onReorder,
  disabled,
  rtl,
  announce,
}: {
  ids: string[];
  onReorder: (ids: string[]) => void;
  disabled?: boolean;
  rtl: boolean;
  // Screen-reader messages: picked up, moved, dropped, cancelled.
  announce?: (
    event: "grabbed" | "moved" | "dropped" | "cancelled",
    id: string,
    position: number,
    total: number,
  ) => void;
}) {
  const [drag, setDrag] = useState<SortableDrag | null>(null);
  const [grabbed, setGrabbed] = useState<{ id: string; from: number } | null>(
    null,
  );
  const grid = useRef<HTMLUListElement>(null);
  const cards = useRef(new Map<string, HTMLLIElement>());
  const positions = useRef(new Map<string, { left: number; top: number }>());
  const order = useRef(ids);
  const reorder = useRef(onReorder);
  useLayoutEffect(() => {
    order.current = ids;
    reorder.current = onReorder;
  });

  // FLIP: cards slide from their previous layout position to the new one.
  const key = ids.join("|");
  useLayoutEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    for (const [id, el] of cards.current) {
      const next = { left: el.offsetLeft, top: el.offsetTop };
      const prev = positions.current.get(id);
      positions.current.set(id, next);
      if (!prev || reduce) continue;
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (dx || dy)
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
          { duration: 220, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
        );
    }
  }, [key]);

  const indexAt = (clientX: number, clientY: number) => {
    const box = grid.current?.getBoundingClientRect();
    if (!box) return -1;
    const x = clientX - box.left;
    const y = clientY - box.top;
    return order.current.findIndex((id) => {
      const el = cards.current.get(id);
      return (
        el &&
        x >= el.offsetLeft &&
        x <= el.offsetLeft + el.offsetWidth &&
        y >= el.offsetTop &&
        y <= el.offsetTop + el.offsetHeight
      );
    });
  };

  function onPointerDown(e: ReactPointerEvent<HTMLLIElement>, id: string) {
    if (disabled || e.button !== 0) return;
    // Buttons, inputs and links inside a card keep their own behaviour.
    if ((e.target as HTMLElement).closest("button, input, textarea, a, label"))
      return;
    const el = e.currentTarget;
    const startX = e.clientX;
    const startY = e.clientY;
    const touch = e.pointerType === "touch";
    const scroller = scrollParent(el);
    let started = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let lastY = startY;
    const preventScroll = (ev: TouchEvent) => ev.preventDefault();

    const begin = (x: number, y: number) => {
      started = true;
      const rect = el.getBoundingClientRect();
      setDrag({
        id,
        x,
        y,
        offsetX: startX - rect.left,
        offsetY: startY - rect.top,
        width: rect.width,
        height: rect.height,
      });
      document.body.style.userSelect = "none";
      document.addEventListener("touchmove", preventScroll, { passive: false });
      const edge = () => {
        const top = scroller ? scroller.getBoundingClientRect().top : 0;
        const bottom = scroller
          ? scroller.getBoundingClientRect().bottom
          : window.innerHeight;
        const step = lastY < top + 80 ? -14 : lastY > bottom - 80 ? 14 : 0;
        if (step) {
          if (scroller) scroller.scrollTop += step;
          else window.scrollBy(0, step);
        }
        frame = requestAnimationFrame(edge);
      };
      frame = requestAnimationFrame(edge);
    };
    const moveTo = (x: number, y: number) => {
      lastY = y;
      setDrag((d) => (d ? { ...d, x, y } : d));
      const target = indexAt(x, y);
      const from = order.current.indexOf(id);
      if (target >= 0 && target !== from) {
        const next = move(order.current, from, target);
        order.current = next;
        reorder.current(next);
      }
    };
    const onMove = (ev: PointerEvent) => {
      const distance = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!started) {
        if (touch) {
          if (distance > 8) finish();
          return;
        }
        if (distance < 5) return;
        begin(ev.clientX, ev.clientY);
      }
      moveTo(ev.clientX, ev.clientY);
    };
    const finish = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      document.removeEventListener("touchmove", preventScroll);
      document.body.style.userSelect = "";
      if (started)
        announce?.(
          "dropped",
          id,
          order.current.indexOf(id) + 1,
          order.current.length,
        );
      setDrag(null);
    };
    if (touch)
      timer = setTimeout(() => {
        navigator.vibrate?.(10);
        begin(startX, startY);
      }, 260);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  const columns = () => {
    const els = order.current
      .map((id) => cards.current.get(id))
      .filter(Boolean);
    const top = els[0]?.offsetTop;
    return Math.max(1, els.filter((el) => el!.offsetTop === top).length);
  };

  function onKeyDown(e: ReactKeyboardEvent<HTMLLIElement>, id: string) {
    if (disabled || e.target !== e.currentTarget) return;
    const list = order.current;
    const index = list.indexOf(id);
    const total = list.length;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (grabbed) {
        setGrabbed(null);
        announce?.("dropped", id, index + 1, total);
      } else {
        setGrabbed({ id, from: index });
        announce?.("grabbed", id, index + 1, total);
      }
      return;
    }
    if (!grabbed || grabbed.id !== id) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      reorder.current(move(list, index, grabbed.from));
      setGrabbed(null);
      announce?.("cancelled", id, grabbed.from + 1, total);
      return;
    }
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      ArrowDown: columns(),
      ArrowUp: -columns(),
    };
    if (!(e.key in step)) return;
    e.preventDefault();
    const to = Math.min(total - 1, Math.max(0, index + step[e.key]));
    if (to === index) return;
    reorder.current(move(list, index, to));
    announce?.("moved", id, to + 1, total);
    requestAnimationFrame(() => cards.current.get(id)?.focus());
  }

  // Props for each sortable <li>.
  const itemProps = (id: string) => ({
    ref: (el: HTMLLIElement | null) => {
      if (el) cards.current.set(id, el);
      else {
        cards.current.delete(id);
        positions.current.delete(id);
      }
    },
    tabIndex: disabled ? -1 : 0,
    "data-id": id,
    onPointerDown: (e: ReactPointerEvent<HTMLLIElement>) =>
      onPointerDown(e, id),
    onKeyDown: (e: ReactKeyboardEvent<HTMLLIElement>) => onKeyDown(e, id),
    onBlur: (e: ReactFocusEvent<HTMLLIElement>) => {
      if (grabbed?.id === id && !e.currentTarget.contains(e.relatedTarget))
        setGrabbed(null);
    },
  });

  return { grid, drag, grabbed, itemProps };
}
