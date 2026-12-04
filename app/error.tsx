"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="wrap page">
    <h1>Chưa tải được nội dung</h1>
    <p className="dim">Thử tải lại trang sau ít phút.</p>
    <button className="button error-return" onClick={reset}>Tải lại</button>
  </div>;
}
