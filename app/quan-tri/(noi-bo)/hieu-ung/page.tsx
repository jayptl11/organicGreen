import { requireAdmin } from "@/lib/auth";
import { readSection } from "@/lib/site-content-data";
import { seasonSettings } from "@/lib/season";
import { SeasonEditor } from "@/components/season-editor";
import "./editor.css";

export const metadata = { title: "Hiệu ứng theo mùa" };

export default async function SeasonPage() {
  const admin = await requireAdmin();
  const { values, revision } = await readSection("seasonal-effects");
  return (
    <>
      <h1>Hiệu ứng theo mùa</h1>
      <p className="dim">Chọn cách trang trí các trang dành cho khách. Bản xem trước thay đổi ngay khi bạn chỉnh.</p>
      <SeasonEditor initial={seasonSettings(values)} revision={revision} demo={admin.demo} />
    </>
  );
}
