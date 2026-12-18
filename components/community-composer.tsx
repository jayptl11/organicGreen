"use client";

import { useEffect, useId, useState } from "react";
import dynamic from "next/dynamic";
import { PenLine, X } from "lucide-react";

const PostEditor = dynamic(() => import("./community-post-editor").then(module => module.PostEditor), {
  loading: () => <p className="dim" role="status">Đang mở trình soạn bài…</p>,
});

export function CommunityComposer({ id }: { id: string }) {
  const panel = useId();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  useEffect(() => setReady(true), []);
  return <div className="detail-panel community-composer">
    <div className="community-composer-bar">
      <button className="community-composer-toggle" type="button" disabled={!ready} aria-controls={panel} aria-expanded={open} onClick={() => {
        setOpen(!open);
        setOpened(true);
      }}><PenLine size={19} aria-hidden="true" /> Bạn muốn chia sẻ gì?</button>
      {open && <button type="button" className="community-composer-close" aria-label="Đóng trình soạn bài" onClick={() => setOpen(false)}>
        <X size={18} aria-hidden="true" /> Đóng
      </button>}
    </div>
    <div id={panel} hidden={!open}>
      {opened && <>
        <p className="dim composer-review-note">Bài viết sẽ hiển thị trên Cộng đồng sau khi được duyệt.</p>
        <PostEditor id={id} revision={0} initial={null} />
      </>}
    </div>
  </div>;
}
