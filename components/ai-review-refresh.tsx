"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function AIReviewRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    function refresh() {
      if (!document.hidden) router.refresh();
    }
    const timer = window.setInterval(refresh, 4000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active, router]);
  return null;
}
