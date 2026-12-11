"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useTranslate } from "@/components/providers/language-provider";

function parentPath(pathname: string) {
  const topicPage = pathname.match(/^(.*\/modules\/[^/]+)\/topics\/[^/]+\/?$/);
  if (topicPage) return topicPage[1];

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2) return null;
  return `/${segments.slice(0, -1).join("/")}`;
}

export function BackNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const translateUI = useTranslate();
  const parent = parentPath(pathname);
  const navigating = useRef(false);

  useEffect(() => {
    navigating.current = false;
  }, [pathname]);

  useEffect(() => {
    if (!parent) return;

    let start: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        start = null;
        return;
      }
      const touch = event.touches[0];
      const target = event.target;
      if (
        touch.clientX > 24 ||
        (target instanceof Element &&
          target.closest("a, button, input, textarea, select, [contenteditable='true']"))
      ) {
        start = null;
        return;
      }
      start = { x: touch.clientX, y: touch.clientY };
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (!start || navigating.current || event.changedTouches.length !== 1) return;
      const touch = event.changedTouches[0];
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;
      start = null;
      if (deltaX >= 80 && Math.abs(deltaY) <= 70) {
        navigating.current = true;
        router.replace(parent);
      }
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, [parent, router]);

  if (!parent) return null;

  return (
    <button
      type="button"
      onClick={() => {
        if (navigating.current) return;
        navigating.current = true;
        router.replace(parent);
      }}
      aria-label={translateUI("Go back")}
      className="focus-ring mb-4 inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      {translateUI("Back")}
    </button>
  );
}
