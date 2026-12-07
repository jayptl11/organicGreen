import type { Metadata } from "next";
import { installGuides, installTip } from "@/lib/install-guide";

export const metadata: Metadata = {
  title: "Tải về",
  description: "Cách cài Organic Green ra màn hình chính trên điện thoại Android, iPhone và iPad.",
  alternates: { canonical: "/tai-ve" },
};

export default function InstallPage() {
  return <div className="og-public og-install">
    <section className="og-install-hero">
      <div className="og-public-wrap og-install-heading">
        <img src="/assets/app-icon-192.png" width={92} height={92} alt="" />
        <div>
          <h1>Cài <em>Organic Green</em></h1>
          <p>Mở Organic Green từ biểu tượng trên màn hình chính của điện thoại.</p>
        </div>
      </div>
    </section>
    <div className="og-public-wrap og-install-guide">
      {installGuides.map(({ id, platform, browser, icon, iconSize, steps }) => <section key={id} className="og-install-device" aria-labelledby={`${id}-heading`}>
        <header>
          <span><img src={icon} width={iconSize} height={iconSize} alt="" /></span>
          <div><h2 id={`${id}-heading`}>{platform}</h2><p>{browser}</p></div>
        </header>
        <ol>{steps.map((step, index) => <li key={index}>{step.map((part, partIndex) =>
          typeof part === "string" ? part : <strong key={partIndex}>{part.emphasis}</strong>)}</li>)}</ol>
      </section>)}
      <p className="og-install-tip">{installTip}</p>
    </div>
  </div>;
}
