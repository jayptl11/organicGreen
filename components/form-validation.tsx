"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export function RouteMain({ children }: { children: ReactNode }) {
  const path = usePathname();
  const innerAdmin = path.startsWith("/quan-tri") && !["/quan-tri/dang-nhap", "/quan-tri/dat-mat-khau"].includes(path);
  const Tag = innerAdmin ? "div" : "main";
  return <Tag id="noi-dung">{children}</Tag>;
}

function fieldError(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const state = field.validity;
  if (state.valueMissing) return field instanceof HTMLSelectElement || (field instanceof HTMLInputElement && field.type === "file")
    ? "Vui lòng chọn một giá trị." : "Vui lòng điền thông tin này.";
  if (state.typeMismatch && field instanceof HTMLInputElement && field.type === "email") return "Nhập địa chỉ email hợp lệ.";
  if (state.tooShort && "minLength" in field) return `Nhập ít nhất ${field.minLength} ký tự.`;
  if (state.patternMismatch) {
    if (field.name === "phone") return "Nhập số điện thoại hợp lệ.";
    if (field.name === "otp") return "Nhập mã xác thực gồm 6 chữ số.";
    if (field.name === "email") return "Nhập địa chỉ email hợp lệ.";
  }
  if (state.rangeUnderflow || state.rangeOverflow) return "Nhập giá trị trong khoảng cho phép.";
  return "Kiểm tra lại định dạng của thông tin này.";
}

export function FormValidation() {
  useEffect(() => {
    let sequence = 0;
    let firstInvalid: HTMLElement | null = null;
    const notes = new WeakMap<HTMLElement, HTMLElement>();
    function onInvalid(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
      const parent = field.closest("label, .field") ?? field.parentElement;
      if (!parent) return;
      event.preventDefault();
      let note = notes.get(field);
      if (!note) {
        note = document.createElement("small");
        note.id = `og-field-error-${++sequence}`;
        note.className = "inline-field-error";
        note.setAttribute("role", "alert");
        parent.append(note);
        notes.set(field, note);
        const descriptions = field.getAttribute("aria-describedby");
        field.setAttribute("aria-describedby", [descriptions, note.id].filter(Boolean).join(" "));
      }
      note.textContent = fieldError(field);
      field.setAttribute("aria-invalid", "true");
      if (firstInvalid) return;
      firstInvalid = field;
      queueMicrotask(() => { firstInvalid?.focus(); firstInvalid = null; });
    }
    function onInput(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLElement)) return;
      const note = notes.get(field);
      if (!note) return;
      note.remove();
      notes.delete(field);
      field.removeAttribute("aria-invalid");
      const descriptions = (field.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(id => id && id !== note.id);
      if (descriptions.length) field.setAttribute("aria-describedby", descriptions.join(" "));
      else field.removeAttribute("aria-describedby");
    }
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("change", onInput, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("change", onInput, true);
    };
  }, []);
  return null;
}
