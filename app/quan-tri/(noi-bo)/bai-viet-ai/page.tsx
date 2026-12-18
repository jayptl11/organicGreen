import type { Metadata } from "next";
import Link from "next/link";
import { AIPostPreview, AIPostRetry, AIPostSettingsForm } from "@/components/ai-post-settings";
import { requireAdmin } from "@/lib/auth";
import { listAIConnectionViews } from "@/lib/ai-connection-store";
import { listAIPostRuns, readAIPostSettings } from "@/lib/ai-post-store";
import { dateInVietnam } from "@/lib/catalog";
import type { AIPostRun } from "@/lib/ai-post-config";
import { communityPostForAdmin } from "@/lib/community-data";
import "@/app/ai-admin.css";

export const metadata: Metadata = { title: "Bài AI Cộng đồng" };
export const maxDuration = 150;

const labels = { running: "Đang chạy", review: "Đã đưa vào hàng duyệt", published: "Đã đăng", error: "Gặp lỗi" };

async function RunRow({ run }: { run: AIPostRun }) {
  const post = ["review", "published"].includes(run.state) ? await communityPostForAdmin(run.post_id).catch(() => null) : null;
  const expired = run.state === "running" && Date.parse(run.lease_until) < Date.now();
  const label = post?.approved && !post.hidden ? "Đã đăng" : post?.hidden ? "Đã ẩn" : expired ? "Lượt chạy gián đoạn" : labels[run.state];
  return <tr>
    <td>{dateInVietnam(run.updated_at)}</td><td>{run.subject || "—"}</td>
    <td>{label}{run.error && <p>{run.error}</p>}{run.draft && run.state === "error" && <small>Đã lưu phần chữ</small>}</td>
    <td>{post ? <Link className="inline-link" href={`/quan-tri/kiem-duyet/${run.post_id}`}>Mở bài</Link> :
      (run.state === "error" || expired) && <AIPostRetry date={run.run_date} />}</td>
  </tr>;
}

export default async function AIPostAdminPage() {
  await requireAdmin();
  const data = await Promise.all([readAIPostSettings(), listAIConnectionViews(), listAIPostRuns()]).catch(() => null);
  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>Bài AI Cộng đồng</h1>
        <p className="dim">Tự động tạo 1 bài mỗi ngày cho mục Cộng đồng theo lịch đã lưu (không ảnh hưởng tới mục Bài viết website).</p>
      </div>
      <Link className="button outline" href="/quan-tri/ai">Quản lý kết nối & tài liệu</Link>
    </div>
    {data ? <>
      <section className="detail-panel admin-panel">
        <h2>Lịch và chủ đề</h2>
        <AIPostSettingsForm key={data[0].revision} settings={data[0]} connections={data[1]} />
      </section>
      <AIPostPreview />
      <section className="detail-panel admin-panel">
        <h2>Nhật ký chạy</h2>
        {data[2].length ? <div className="table-wrap"><table>
          <thead><tr><th>Thời điểm</th><th>Chủ đề</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{data[2].map(run => <RunRow key={run.run_date} run={run} />)}</tbody>
        </table></div> : <p>Chưa có lượt chạy nào.</p>}
      </section>
    </> : <p className="empty">Kho bài viết AI chưa sẵn sàng.</p>}
  </>;
}
