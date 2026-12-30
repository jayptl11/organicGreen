"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowLeftRight, Wind, Check, ExternalLink } from "lucide-react";
import { SeasonLayer } from "./season-effects";
import { seasonAt, choices, seasons, type SeasonSettings } from "@/lib/season";
import { saveSiteSection } from "@/app/site-content-actions";
import { useAdminUnsavedChanges } from "./admin-navigation";

const keys = <T extends object>(obj: T) => Object.keys(obj) as (keyof T)[];
const windIcons = { auto: ArrowLeftRight, left: ArrowLeft, right: ArrowRight, still: Wind };
const descriptions = {
  xuan: "Cánh đào hồng và mai vàng",
  ha: "Lá trúc và bướm",
  thu: "Lá phong và bạch quả",
  dong: "Tuyết nhẹ và cành thông",
  tet: "Hoa đào và mai vàng đón Tết",
};

export function SeasonEditor({
  initial,
  revision,
  demo,
}: {
  initial: SeasonSettings;
  revision: number;
  demo: boolean;
}) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [version, setVersion] = useState(revision);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion:reduce)");
    const sync = () => setReduced(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);
  const season = seasonAt(values.mode);
  const disabled = values.enabled === "off";
  const dirty = keys(choices).some((key) => values[key] !== saved[key]);
  useAdminUnsavedChanges(dirty || pending);
  function change<K extends keyof SeasonSettings>(key: K, value: SeasonSettings[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setNote("");
    setError("");
  }
  function options<K extends "wind" | "mode" | "density" | "strength">(key: K, label: string) {
    const group = choices[key];
    return (
      <fieldset disabled={disabled || (key === "strength" && values.wind === "still")}>
        <legend>{label}</legend>
        <div className="season-options">
          {keys(group).map((value) => {
            const Icon = key === "wind" ? windIcons[value as keyof typeof windIcons] : null;
            return (
              <button
                type="button"
                key={String(value)}
                aria-pressed={values[key] === value}
                onClick={() => change(key, value as SeasonSettings[K])}
              >
                {Icon && <Icon size={16} aria-hidden />}
                {String(group[value])}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }
  async function save() {
    setPending(true);
    setError("");
    setNote("");
    try {
      const form = new FormData();
      for (const key of keys(choices)) form.set(key, values[key]);
      const result = await saveSiteSection("seasonal-effects", version, form);
      if (result.error || !result.revision) return setError(result.error || "Chưa lưu được. Vui lòng thử lại.");
      setSaved(values);
      setVersion(result.revision);
      setNote("Đã lưu hiệu ứng theo mùa.");
    } catch {
      setError("Kết nối bị gián đoạn. Bạn có thể lưu lại.");
    } finally {
      setPending(false);
    }
  }
  const url =
    "/?" +
    new URLSearchParams({
      mua: values.mode,
      gio: values.wind,
      suc: values.strength,
      matdo: values.density,
      vien: values.header,
    });
  return (
    <div className="season-editor">
      <fieldset className="season-controls detail-panel" disabled={pending}>
        <label className="season-switch">
          Hiển thị hiệu ứng
          <input
            type="checkbox"
            role="switch"
            checked={!disabled}
            onChange={(e) => change("enabled", e.target.checked ? "on" : "off")}
          />
        </label>
        {options("mode", "Chọn mùa")}
        {values.mode === "auto" && <small>Xuân tháng 1–3, Hạ 4–6, Thu 7–9, Đông 10–12 theo giờ Việt Nam.</small>}
        {values.mode === "tet" && <small>Chế độ Tết được giữ đến khi bạn chọn lại mùa hoặc Theo tháng.</small>}
        {options("density", "Mật độ")}
        {options("wind", "Hướng gió")}
        {options("strength", "Sức gió")}
        <label className="season-switch">
          Trang trí hai góc đầu trang
          <input
            type="checkbox"
            role="switch"
            checked={values.header === "on"}
            disabled={disabled}
            onChange={(e) => change("header", e.target.checked ? "on" : "off")}
          />
        </label>
        <div className="product-actions">
          <button className="button" type="button" disabled={!dirty} onClick={save}>
            <Check size={16} aria-hidden />
            {pending ? "Đang lưu…" : "Lưu thay đổi"}
          </button>
          <button
            className="button outline"
            type="button"
            disabled={!dirty}
            onClick={() => {
              setValues(saved);
              setNote("");
              setError("");
            }}
          >
            Hoàn tác
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {note && (
          <p className="form-message success-message" role="status">
            {note}
          </p>
        )}
      </fieldset>
      <section className="season-demo detail-panel">
        <div className="section-heading">
          <h2>Xem trước</h2>
          {demo && !disabled && (
            <a className="inline-link" href={url} target="_blank" rel="noopener noreferrer">
              Mở Trang chủ <ExternalLink size={15} />
            </a>
          )}
        </div>
        <div className="season-sample">
          <div className="season-sample-trim" data-season={season} data-decor={!disabled && values.header === "on"}>
            <img src="/assets/home/nt-vina-outro.webp" alt="Nam Thành" width={64} height={39} />
          </div>
          <div className="season-sample-body">
            <strong>{disabled ? "Đã tắt" : seasons[season]}</strong>
            {!disabled && <span>{descriptions[season]}</span>}
          </div>
          <SeasonLayer season={season} settings={values} preview />
        </div>
        <p className="dim">
          {reduced
            ? "Thiết bị đang bật Giảm chuyển động. Chỉ hiển thị trang trí tĩnh."
            : "Hiệu ứng rơi nhẹ cả ở giữa trang và mờ bớt khi khách nhập biểu mẫu."}
        </p>
      </section>
    </div>
  );
}
