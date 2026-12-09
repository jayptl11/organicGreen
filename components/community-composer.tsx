"use client";

import { useEffect, useId, useState } from "react";
import dynamic from "next/dynamic";
import { PenLine } from "lucide-react";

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
    <button className="community-composer-toggle" type="button" disabled={!ready} aria-controls={panel} aria-expanded={open} onClick={() => {
      setOpen(!open);
      setOpened(true);
    }}><PenLine size={19} aria-hidden="true" /> Bạn muốn chia sẻ gì?</button>
    <div id={panel} hidden={!open}>{opened && <PostEditor id={id} revision={0} initial={null} />}</div>
  </div>;
}
