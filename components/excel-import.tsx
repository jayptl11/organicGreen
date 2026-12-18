"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { ImportResult } from "@/lib/excel-columns";

export function ExcelImport() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult>({});
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function send(phase: "preview" | "apply") {
    if (!file) return;
    setPending(true);
    const body = new FormData();
    body.set("phase", phase);
    body.set("file", file);
    if (phase === "apply" && result.checksum) body.set("checksum", result.checksum);
    try {
      const response = await fetch("/quan-tri/san-pham/nhap-excel/xu-ly", { method: "POST", body });
      const data = await response.json() as ImportResult;
      setResult(data);
      if (phase === "apply" && data.imported !== undefined) {
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      }
    } catch {
      setResult({ error: "Chưa gửi được tệp. Kiểm tra kết nối và thử lại." });
    } finally {
      setPending(false);
    }
  }

  return <div className="excel-import">
    <form className="form" onSubmit={(event) => { event.preventDefault(); void send("preview"); }}>
      <label className="field">Chọn tệp Excel<input ref={inputRef} type="file" accept=".xlsx" required disabled={pending}
        onChange={(event) => { setFile(event.target.files?.[0] || null); setResult({}); }} /><small>Tệp .xlsx tối đa 2 MB.</small></label>
      <button className="button" disabled={!file || pending}>{pending ? "Đang xử lý…" : "Kiểm tra danh sách"}</button>
    </form>
    {result.error && <p className="form-message error-message" role="alert">{result.error}</p>}
    {result.errors && <div className="form-message error-message" role="alert"><strong>Sửa các dòng dưới đây trước khi nhập.</strong>
      <ul>{result.errors.map((issue, index) => <li key={index}>{issue}</li>)}</ul></div>}
    {result.rows && <div className="import-preview">
      <h2>Xem trước dữ liệu</h2>
      <p>{result.rows.filter((row) => row.change === "new").length} thêm mới (lưu nháp) · {result.rows.filter((row) => row.change === "update").length} cập nhật sản phẩm sẵn có</p>
      <div className="table-wrap">
        <table><thead><tr><th scope="col">Dòng</th><th scope="col">Mã</th><th scope="col">Tên</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{result.rows.map((row) => <tr key={row.row}>
            <td>{row.row}</td><td>{row.code}</td><td>{row.name}</td><td>{row.change === "new" ? "Thêm nháp" : "Cập nhật"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <button type="button" className="button" disabled={pending} onClick={() => void send("apply")}>Xác nhận nhập</button>
    </div>}
    {result.imported !== undefined && <p className="form-message success-message" role="status">
      Đã nhập {result.imported} sản phẩm.{" "}
      <Link href="/quan-tri/san-pham?trangthai=draft" className="inline-link">Xem các sản phẩm nháp →</Link>
    </p>}
  </div>;
}
