import type { Metadata } from "next";
import { Info } from "lucide-react";
import { Breadcrumb } from "@/components/public";
import { installGuides, installTip } from "@/lib/install-guide";

export const metadata: Metadata = {
  title: "Tải về",
  description: "Cách cài Organic Green ra màn hình chính trên điện thoại Android, iPhone và iPad.",
  alternates: { canonical: "/tai-ve" },
};

export default function InstallPage() {
  return <div className="og-public og-install">
    <section className="og-install-hero">
      <div className="og-public-wrap">
        <Breadcrumb items={[[null, "Tải về"]]} />
        <div className="og-install-heading">
          <img src="/assets/app-icon-192.png" width={92} height={92} alt="" />
          <div>
            <h1>Cài <em>Organic Green</em></h1>
            <p>Thêm biểu tượng Organic Green ra màn hình chính để tra cứu sản phẩm và nhắn tư vấn chỉ với một chạm.</p>
          </div>
        </div>
      </div>
    </section>
    <div className="og-public-wrap og-install-guide">
      {installGuides.map(({ id, platform, browser, icon, iconSize, steps }) => <section key={id} className="og-install-device" aria-labelledby={`${id}-heading`}>
        <header>
          <span><img src={icon} width={iconSize} height={iconSize} alt="" /></span>
          <div><h2 id={`${id}-heading`}>{platform}</h2><p>{browser}</p></div>
        </header>
        <ol>{steps.map((step, index) => <li key={index}><span className="og-install-step-num" aria-hidden="true">{index + 1}</span><span>{step.map((part, partIndex) =>
          typeof part === "string" ? part : <strong key={partIndex}>{part.emphasis}</strong>)}</span></li>)}</ol>
      </section>)}
      <p className="og-install-tip"><Info size={18} aria-hidden="true" /><span>{installTip}</span></p>
    </div>
  </div>;
}
