"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function SessionNotice() {
  const path = usePathname();
  const params = useSearchParams();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const state = params.get("phien");
    if (!["dang-nhap", "dang-xuat"].includes(state ?? "")) return;
    const clean = new URL(window.location.href);
    clean.searchParams.delete("phien");
    window.history.replaceState(null, "", clean);
    setNotice(state === "dang-nhap" ? "Đã đăng nhập." : "Đã đăng xuất.");
  }, [path, params]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  return notice ? <p className="session-toast" role="status">{notice}</p> : null;
}
