"use client";

import { useEffect } from "react";
import { isFrontendPath } from "@/lib/navigation/frontend-paths";

/** Switching authored and legacy styles requires a new document, including body classes. */
export function LegacyNavigationBoundary() {
  useEffect(() => {
    const navigate = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin || !isFrontendPath(url.pathname)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      location.assign(url.href);
    };
    window.addEventListener("click", navigate, true);
    return () => window.removeEventListener("click", navigate, true);
  }, []);
  return null;
}
