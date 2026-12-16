"use client";
import { useEffect, useRef } from "react";
import { trackFormPixel } from "@/features/forms/services/meta-pixel";
export function LandingPixel({ id, slug }: { id: string; slug: string }) {
  const seen = useRef("");
  useEffect(() => {
    const key = id + "/" + slug;
    if (seen.current !== key) {
      trackFormPixel(id, "PageView");
      seen.current = key;
    }
    const click = (e: MouseEvent) => {
      const event =
        e.target instanceof Element
          ? e.target.closest("a[data-lp-event]")?.getAttribute("data-lp-event")
          : null;
      if (event) trackFormPixel(id, event);
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, [id, slug]);
  return null;
}
