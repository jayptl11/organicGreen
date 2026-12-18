"use client";

import { useState } from "react";
import type { CommunityPost } from "@/lib/community";
import { AIReviewEditor } from "./ai-post-settings";
import { ModeratePostForm } from "./community-forms";

export function ModerationDecisionPanels({ post }: { post: CommunityPost }) {
  const [hasUnsavedAIEdit, setHasUnsavedAIEdit] = useState(false);
  const canEditAI = Boolean(post.pending?.ai_generated && ["pending", "changes"].includes(post.review_state));

  return <>
    {canEditAI && post.pending && <section className="detail-panel admin-panel">
      <h2>Sửa bài AI chờ duyệt</h2>
      <AIReviewEditor key={post.revision} id={post.id} revision={post.revision} content={post.pending}
        onDirtyChange={setHasUnsavedAIEdit} />
    </section>}
    {post.review_state !== "deleted" && <section className="detail-panel admin-panel">
      <h2>Quyết định kiểm duyệt</h2>
      <ModeratePostForm post={post} hasUnsavedAIEdit={hasUnsavedAIEdit} />
    </section>}
  </>;
}
