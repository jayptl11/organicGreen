"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ConsultForm } from "./consult-form";

const consultUrl = "/lien-he#nhan-tu-van";
type Product = { slug: string; label: string };
type Request = Product & { submission: string; trigger: HTMLAnchorElement };
const OpenConsultation = createContext<((request: Request) => void) | null>(null);

export function ConsultationProvider({ children, demo }: { children: ReactNode; demo: boolean }) {
  const [request, setRequest] = useState<Request | null>(null);
  return <OpenConsultation.Provider value={setRequest}>
    {children}
    {request && <ConsultationDialog request={request} demo={demo} onClose={() => setRequest(null)} />}
  </OpenConsultation.Provider>;
}

function ConsultationDialog({ request, demo, onClose }: { request: Request; demo: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return <dialog ref={dialog} className="consultation-dialog" aria-labelledby="consultation-title"
    aria-describedby="consultation-description"
    onClose={() => { onClose(); request.trigger.focus({ preventScroll: true }); }}
    onPointerDown={event => {
      pressedBackdrop.current = event.target === event.currentTarget;
    }}
    onClick={event => {
      if (!pressedBackdrop.current || event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
        dialog.current?.close();
      }
    }}>
    <header className="consultation-dialog-head">
      <div><h2 id="consultation-title">Nhận tư vấn</h2>
        <p id="consultation-description">Để lại thông tin, Organic Green sẽ liên hệ với bạn.</p></div>
      <button className="consultation-dialog-close" type="button" aria-label="Đóng form tư vấn" onClick={() => dialog.current?.close()}>
        <X size={22} aria-hidden="true" />
      </button>
    </header>
    <ConsultForm product={request.label} slug={request.slug} submission={request.submission} demo={demo} inDialog />
  </dialog>;
}

export function ConsultationLink({ children, className, href = consultUrl, label, product, onOpen }: {
  children: ReactNode; className?: string; href?: string; label?: string; product?: Product; onOpen?: () => void;
}) {
  const open = useContext(OpenConsultation);
  const target = /^\/lien-he\/?(?:[?#]|$)/.test(href) ? new URL(href, "https://organic-green.invalid") : null;
  const opens = target && (!target.hash || target.hash === "#nhan-tu-van");
  return <Link href={href} prefetch={false} className={className} aria-label={label} aria-haspopup={opens ? "dialog" : undefined}
    onClick={event => {
      if (!opens || !open || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || typeof window.crypto?.randomUUID !== "function" ||
        typeof window.HTMLDialogElement?.prototype.showModal !== "function") return;
      event.preventDefault();
      const slug = product?.slug ?? target.searchParams.get("san-pham")?.slice(0, 160) ?? "";
      open({ slug, label: product?.label ?? slug, submission: window.crypto.randomUUID(), trigger: event.currentTarget });
      onOpen?.();
    }}>{children}</Link>;
}
