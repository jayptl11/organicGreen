"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="wrap page">
    <h1>Chưa tải được nội dung</h1>
    <p className="dim">Thử tải lại trang sau ít phút.</p>
    <div className="product-actions error-return">
      <button type="button" className="button" onClick={reset}>Tải lại</button>
      <Link className="button outline" href="/">Về Trang chủ</Link>
    </div>
  </div>;
}
