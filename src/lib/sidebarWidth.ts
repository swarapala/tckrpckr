import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

// Sidebar width on large screens, in px. Below SNAP_AT while dragging, it folds to an icons-only rail.
export const SIDEBAR_DEFAULT = 256;
export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 420;
export const SIDEBAR_COLLAPSED = 72;
const SNAP_AT = 150;
const STEP = 16;
const STORAGE_KEY = 'strikewise:sidebar';

interface Saved {
  width: number;
  collapsed: boolean;
}

const clamp = (w: number) => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(w)));

function load(): Saved {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && typeof parsed.width === 'number') {
      return { width: clamp(parsed.width), collapsed: parsed.collapsed === true };
    }
  } catch {
    // Storage unavailable: use defaults
  }
  return { width: SIDEBAR_DEFAULT, collapsed: false };
}

/** Width and collapsed state of the desktop sidebar, remembered between visits. */
export function useSidebarWidth() {
  const [state, setState] = useState<Saved>(load);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; width: number; saved: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore: width just won't persist
    }
  }, [state]);

  // While dragging, keep the resize cursor everywhere and stop text from being selected
  useEffect(() => {
    if (!dragging) return;
    const { cursor, userSelect } = document.body.style;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = cursor;
      document.body.style.userSelect = userSelect;
    };
  }, [dragging]);

  const toggleCollapsed = useCallback(() => setState((s) => ({ ...s, collapsed: !s.collapsed })), []);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      startRef.current = { x: e.clientX, width: state.collapsed ? SIDEBAR_COLLAPSED : state.width, saved: state.width };
      setDragging(true);
    },
    [state]
  );

  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    const start = startRef.current;
    if (!start) return;
    const next = start.width + (e.clientX - start.x);
    // Folding up keeps the width from before the drag, so expanding again restores it
    setState(next < SNAP_AT ? { width: start.saved, collapsed: true } : { width: clamp(next), collapsed: false });
  }, []);

  const onPointerUp = useCallback((e: PointerEvent<HTMLElement>) => {
    if (!startRef.current) return;
    startRef.current = null;
    setDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  }, []);

  const onKeyDown = useCallback((e: KeyboardEvent<HTMLElement>) => {
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        setState((s) =>
          s.collapsed ? s : s.width - STEP < SIDEBAR_MIN ? { ...s, collapsed: true } : { ...s, width: clamp(s.width - STEP) }
        );
        break;
      case 'ArrowRight':
        e.preventDefault();
        setState((s) => (s.collapsed ? { ...s, collapsed: false } : { ...s, width: clamp(s.width + STEP) }));
        break;
      case 'Enter':
        e.preventDefault();
        setState((s) => ({ ...s, collapsed: !s.collapsed }));
        break;
    }
  }, []);

  return {
    width: state.collapsed ? SIDEBAR_COLLAPSED : state.width,
    collapsed: state.collapsed,
    dragging,
    toggleCollapsed,
    resetWidth: () => setState({ width: SIDEBAR_DEFAULT, collapsed: false }),
    handleProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown },
  };
}
