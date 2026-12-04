"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { catalogUrl } from "@/lib/catalog";

const chapters = [
  {
    title: "Nhà máy Nam Thành",
    copy: "Nam Thành bắt đầu sản xuất thức ăn cho gia súc, gia cầm từ năm 2004 và đưa sản phẩm trực tiếp từ nhà máy đến người chăn nuôi.",
    photo: "/assets/nha-may.webp",
    alt: "Người lao động kiểm tra nguyên liệu trong nhà máy thức ăn chăn nuôi",
  },
  {
    title: "Trang trại liên kết",
    copy: "Trong chuỗi Organic Green, trang trại kết nối khâu sản xuất thức ăn với khâu chế biến và phân phối thực phẩm.",
    photo: "/assets/trang-trai.webp",
    alt: "Người chăn nuôi kiểm tra máng ăn tại trại heo",
  },
  {
    title: "Thức ăn theo giai đoạn",
    copy: "Danh mục có thức ăn cho heo, gà và ngan/vịt. Dòng 1101S dùng cho heo tập ăn đến 20 kg.",
    photo: "/assets/khu-um.webp",
    alt: "Gà con tại khu úm trong trang trại",
  },
] as const;

const feedLinks = [["heo", "Thức ăn cho heo"], ["ga", "Thức ăn cho gà"], ["ngan-vit", "Thức ăn cho ngan/vịt"]];
const chapterDuration = 7600;

export function HomeJourney() {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [hovering, setHovering] = useState(false);
  const chapter = chapters[active];

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduced(preference.matches);
    const updateVisibility = () => setPageVisible(!document.hidden);
    updateMotion();
    updateVisibility();
    preference.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);

    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      setInView(entry.intersectionRatio >= 0.35);
    }, { threshold: 0.35 }) : null;
    if (observer) observer.observe(element);
    else setInView(true);

    return () => {
      observer?.disconnect();
      preference.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  const autoplay = playChoice ?? !reduced;
  const advancing = autoplay && inView && pageVisible && !hovering;
  useEffect(() => {
    if (!advancing) return;
    const timer = window.setTimeout(() => setActive((index) => (index + 1) % chapters.length), chapterDuration);
    return () => window.clearTimeout(timer);
  }, [active, advancing]);

  return <section ref={section} id="hanh-trinh" className="og-home-journey" aria-labelledby="home-journey-title"
    data-chapter={active} data-animate={!reduced || playChoice === true} onFocusCapture={(event) => {
      if (event.target.matches(":focus-visible") && !event.target.classList.contains("og-home-journey-toggle")) {
        setPlayChoice(false);
      }
    }}>
    <figure className="og-home-story-photo" data-home-reveal="photo">
      {chapters.map((item, index) => <img key={item.photo} src={item.photo} alt={item.alt} width={1536} height={1024}
        loading="lazy" data-current={active === index} aria-hidden={active !== index} />)}
      <figcaption>Ảnh minh họa</figcaption>
    </figure>
    {active === 2 && <img className="og-home-story-pack" src="/assets/1101s.png" alt="Bao bì thức ăn chăn nuôi 1101S"
      width={1024} height={1024} loading="lazy" />}
    <div className="og-home-wrap og-home-story-content" onPointerEnter={(event) => {
      if (event.pointerType === "mouse") setHovering(true);
    }} onPointerLeave={() => setHovering(false)}>
      <div className="og-home-story-heading">
        <h2 id="home-journey-title" data-home-reveal="heading">Từ nhà máy đến trang trại</h2>
        <button className="og-home-glass og-home-glass-on-photo og-home-motion-button og-home-journey-toggle" type="button"
          aria-label={autoplay ? "Tạm dừng tự chuyển chặng" : "Bật tự chuyển chặng"}
          title={autoplay ? "Tạm dừng tự chuyển chặng" : "Bật tự chuyển chặng"} data-icon={autoplay ? "pause" : "play"}
          onClick={() => { setPlayChoice(!autoplay); setHovering(false); }}>
          <span aria-hidden="true" />
        </button>
      </div>
      <div className="og-home-story-steps" role="group" aria-label="Các chặng trong hành trình">
        {chapters.map((item, index) => <button type="button" key={item.title} aria-pressed={index === active}
          onClick={() => { setPlayChoice(false); setActive(index); }}>{item.title}</button>)}
      </div>
      <div className="og-home-story-progress" aria-hidden="true">
        {advancing && <span key={active} style={{ animationDuration: chapterDuration + "ms" }} />}
      </div>
      <div className="og-home-story-detail" aria-live={autoplay ? "off" : "polite"}>
        <p key={active} className="og-home-story-copy">{chapter.copy}</p>
        {active === 2 && <ul className="og-home-category-links">
          {feedLinks.map(([animal, label]) =>
            <li key={animal}><Link href={catalogUrl({ danhmuc: "thuc-an", vatnuoi: animal })}>{label}</Link></li>)}
        </ul>}
      </div>
    </div>
  </section>;
}
