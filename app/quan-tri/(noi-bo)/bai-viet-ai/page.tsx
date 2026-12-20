import type { Metadata } from "next";
import Link from "next/link";
import { AIPostPreview, AIPostRetry, AIPostSettingsForm } from "@/components/ai-post-settings";
import { requireAdmin } from "@/lib/auth";
import { listAIConnectionViews } from "@/lib/ai-connection-store";
import { listAIPostRuns, readAIPostSettings } from "@/lib/ai-post-store";
import { dateInVietnam, param, type Query } from "@/lib/catalog";
import { aiPostSchedules, mainAIPostSlot, type AIPostRun } from "@/lib/ai-post-config";
import { communityPostForAdmin } from "@/lib/community-data";
import "@/app/ai-admin.css";

export const metadata: Metadata = { title: "Bài AI Cộng đồng" };
export const maxDuration = 150;

const labels = { running: "Đang chạy", review: "Đã đưa vào hàng duyệt", published: "Đã đăng", error: "Gặp lỗi" };
const tabs = [["", "Lịch và chủ đề"], ["tao-thu", "Tạo thử"], ["nhat-ky", "Nhật ký chạy"]] as const;
const pagePath = "/quan-tri/bai-viet-ai";

async function RunRow({ run, activeSlots }: { run: AIPostRun; activeSlots: string[] }) {
  const post = ["review", "published"].includes(run.state) ? await communityPostForAdmin(run.post_id).catch(() => null) : null;
  const expired = run.state === "running" && Date.parse(run.lease_until) < Date.now();
  const label = post?.approved && !post.hidden ? "Đã đăng" : post?.hidden ? "Đã ẩn" : expired ? "Lượt chạy gián đoạn" : labels[run.state];
  const slot = run.slot_id ?? mainAIPostSlot;
  return <tr>
    <td>{dateInVietnam(run.updated_at)}{run.scheduled_time && <p className="dim">Lịch {run.scheduled_time}</p>}</td><td>{run.subject || "—"}</td>
    <td>{label}{run.error && <p>{run.error}</p>}{run.draft && run.state === "error" && <small>Đã lưu phần chữ</small>}</td>
    <td>{post ? <Link className="inline-link" href={`/quan-tri/kiem-duyet/${run.post_id}`}>Mở bài</Link> :
      (run.state === "error" || expired) && (activeSlots.includes(slot) ? <AIPostRetry date={run.run_date} slot={slot} /> :
        <span className="dim">Lịch đã tắt hoặc đã gỡ</span>)}</td>
  </tr>;
}

export default async function AIPostAdminPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const requested = param(await searchParams, "muc");
  const tab = tabs.find(([value]) => value === requested)?.[0] ?? "";
  const [settings, connections, runs] = await Promise.all([
    readAIPostSettings().catch(() => null),
    tab === "" ? listAIConnectionViews().catch(() => null) : null,
    tab === "nhat-ky" ? listAIPostRuns().catch(() => null) : null,
  ]);
  const schedules = settings ? aiPostSchedules(settings) : [];
  const activeSlots = schedules.filter(schedule => schedule.mode !== "off").map(schedule => schedule.id);
  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>Bài AI Cộng đồng</h1>
        <p className="dim">Đặt giờ, đề tài và chế độ đăng cho từng bài AI trong Cộng đồng.</p>
      </div>
      <Link className="button outline" href="/quan-tri/ai">Quản lý kết nối & tài liệu</Link>
    </div>
    <nav className="filters ai-console-nav" aria-label="Bài AI Cộng đồng">
      {tabs.map(([value, label]) => <Link key={value} href={value ? `${pagePath}?muc=${value}` : pagePath}
        className={"chip" + (tab === value ? " active" : "")} aria-current={tab === value ? "page" : undefined}>{label}</Link>)}
    </nav>
    {settings && tab === "" && connections && (
      <section className="detail-panel admin-panel">
        <h2>Lịch và chủ đề</h2>
        <AIPostSettingsForm key={settings.revision} settings={settings} connections={connections} />
      </section>
    )}
    {settings && tab === "tao-thu" && <AIPostPreview schedules={schedules} />}
    {settings && tab === "nhat-ky" && runs && (
      <section className="detail-panel admin-panel">
        <h2>Nhật ký chạy</h2>
        {runs.length ? <div className="table-wrap"><table>
          <thead><tr><th>Thời điểm</th><th>Chủ đề</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{runs.map(run => <RunRow key={run.post_id} run={run} activeSlots={activeSlots} />)}</tbody>
        </table></div> : <p>Chưa có lượt chạy nào.</p>}
      </section>
    )}
    {(!settings || (tab === "" && !connections) || (tab === "nhat-ky" && !runs)) &&
      <p className="empty">Chưa tải được dữ liệu bài viết AI. Vui lòng thử lại.</p>}
  </>;
}
