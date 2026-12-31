import { ReportFilter } from "./chat-admin-nav";
import Link from "next/link";
import { insights } from "@/lib/chat-insights";

const labels: Record<string, string> = {
  product: "Tìm sản phẩm",
  price: "Hỏi giá",
  dealer: "Làm đại lý",
  buy: "Đặt mua",
  other: "Khác",
  guest: "Khách",
  preview: "Thử nghiệm",
  faq: "Soạn FAQ",
};
const money = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 8 }) + " USD";
const ratio = (a: number, b: number) =>
  b ? ((100 * a) / b).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + "%" : "—";
export async function ChatReport({ days, tab, filter }: { days: number; tab: string; filter: string }) {
  const data = await insights(days).catch(() => null);
  if (!data)
    return <p className="empty">Chưa tải được báo cáo chi tiết. Kiểm tra kết nối và cập nhật dữ liệu Chatbox.</p>;
  const { opens, stages: s, products, intents, formIntents, models, clicks, asks, ms } = data;
  const rows = [...products].filter(([code]) => code.toLowerCase().includes(filter.toLowerCase()));
  const needs = data.intentConversions.filter((v) => !filter || filter === v.key);
  const funnel = [
    ["Mở chat", opens],
    ["Đặt câu hỏi", s.ask.size],
    ["Mở biểu mẫu", s.form.size],
    ["Gửi yêu cầu", s.submit.size],
    ["Đã liên hệ", s.contacted.size],
    ["Chốt đơn", s.won.size],
  ] as const;
  const title =
    tab === "san-pham"
      ? "Sản phẩm được quan tâm"
      : tab === "nhu-cau"
        ? "Nhu cầu của khách"
        : tab === "van-hanh"
          ? "Vận hành AI"
          : "Từ trò chuyện đến tư vấn";
  return (
    <section className="detail-panel admin-panel chat-report">
      <div className="section-heading">
        <h2>{title}</h2>
        <nav aria-label="Khoảng thời gian">
          {[1, 7, 30].map((n) => (
            <Link
              key={n}
              scroll={false}
              className={"chip" + (n === days ? " active" : "")}
              aria-current={n === days ? "page" : undefined}
              href={
                "/quan-tri/chatbox?muc=" +
                tab +
                "&ngay=" +
                n +
                (filter ? "&loc=" + encodeURIComponent(filter) : "")
              }
            >
              {n === 1 ? "Hôm nay" : n + " ngày"}
            </Link>
          ))}
        </nav>
      </div>
      <p className="dim">Theo giờ Việt Nam · Dữ liệu chi tiết tính từ khi bật báo cáo.</p>
      {(tab === "san-pham" || tab === "nhu-cau") && (
        <ReportFilter days={days} tab={tab} value={filter} labels={labels} />
      )}
      {tab === "san-pham" ? (
        rows.length ? (
          <div className="chat-report-table">
            <table>
              <thead>
                <tr>
                  {["Mã", "Hỏi", "Xem thẻ", "Mở form", "Đã gửi", "Phiên gửi / quan tâm"].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows
                  .sort((a, b) => b[1].ask - a[1].ask || b[1].submit - a[1].submit)
                  .map(([code, p]) => (
                    <tr key={code}>
                      <th>{code}</th>
                      <td data-label="Hỏi">{p.ask}</td>
                      <td data-label="Xem thẻ">{p.view}</td>
                      <td data-label="Mở form">{p.form}</td>
                      <td data-label="Đã gửi">{p.submit}</td>
                      <td data-label="Phiên gửi / quan tâm">
                        {ratio(
                          data.productConversions.get(code)?.sent ?? 0,
                          data.productConversions.get(code)?.total ?? 0,
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Chưa có tương tác với sản phẩm.</p>
        )
      ) : tab === "nhu-cau" ? (
        <>
          {needs.map((v) => (
            <p key={v.key}>
              <strong>{labels[v.key]}</strong> · {v.sent}/{v.total} phiên có gửi yêu cầu ({ratio(v.sent, v.total)})
            </p>
          ))}
          {formIntents.size > 0 && !filter && (
            <p>Mở biểu mẫu · {[...formIntents].map(([k, n]) => labels[k] + " " + n).join(" · ")}</p>
          )}
          {asks ? (
            <>
              {[...intents]
                .filter(([key]) => !filter || key === filter)
                .sort((a, b) => b[1] - a[1])
                .map(([key, n]) => (
                  <div className="report-line" key={key}>
                    <span>{labels[key] || labels.other}</span>
                    <progress max={asks} value={n} />
                    <strong>
                      {n} · {ratio(n, asks)}
                    </strong>
                  </div>
                ))}
              <p>{asks} câu hỏi. Mỗi câu ghi nhận một nhu cầu chính.</p>
            </>
          ) : (
            <p>Chưa có câu hỏi trong kỳ.</p>
          )}
        </>
      ) : tab === "van-hanh" ? (
        <>
          <p>
            Thời gian trả lời trung bình cho khách · {asks ? Math.round(ms / asks) + " ms" : "Chưa có dữ liệu"}
          </p>
          {!models.size && <p>Chưa ghi nhận lượt gọi AI.</p>}
          {[...models].map(([key, m]) => {
            const [provider, model, scope] = key.split(" / ");
            return (
              <article key={key}>
                <strong>{model}</strong>
                <p>
                  {provider} · {labels[scope]} · {m.calls} lượt gọi · {ratio(m.errors, m.calls)} lỗi ·{" "}
                  {Math.round(m.elapsed / m.calls)} ms/lượt
                </p>
                <p>
                  {m.tokensKnown
                    ? m.input +
                      " token vào · " +
                      m.output +
                      " token ra (" +
                      m.tokensKnown +
                      "/" +
                      m.calls +
                      " lượt đủ dữ liệu)"
                    : "Chưa có dữ liệu token"}
                </p>
                <p>Phí thực tế · {m.calls - m.unknown - m.estimated ? money(m.actual) : "Chưa có dữ liệu"}</p>
                <p>Ước tính · {m.estimated ? money(m.estimate) : "Chưa có dữ liệu"}</p>
                <small>
                  {[...m.sources].join(", ")} {m.unknown > 0 && " · " + m.unknown + " lượt chưa có dữ liệu phí"}
                </small>
              </article>
            );
          })}
          <p className="dim">
            Mỗi lần thử lại được tính riêng. Tra trực tiếp trong danh mục và FAQ không gọi model.
          </p>
        </>
      ) : (
        <>
          <p>
            <strong>{ratio(s.submit.size, opens)}</strong> phiên mở chat đã gửi yêu cầu. Có {s.direct.size} phiên
            gửi ngay trước khi hỏi.
          </p>
          {funnel.map(([name, n]) => (
            <div className="report-line" key={name}>
              <span>{name}</span>
              <progress value={n} max={opens || 1} />
              <strong>{n}</strong>
            </div>
          ))}
          <p className="dim">
            Có {data.abandoned} phiên mở biểu mẫu nhưng chưa gửi. Mỗi bước tính một lần mỗi phiên. Có thể mở form
            trực tiếp. Trạng thái liên hệ và chốt đơn theo yêu cầu hiện tại.
          </p>
          <p>
            Lượt bấm liên hệ · Gọi {clicks.phone} · Zalo {clicks.zalo} · Messenger {clicks.messenger}
          </p>
        </>
      )}
    </section>
  );
}
