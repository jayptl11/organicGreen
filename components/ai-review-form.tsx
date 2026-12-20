"use client";

import { useActionState } from "react";
import { retryAIReviewAction } from "@/app/ai-actions";
import type { ReviewKind } from "@/lib/ai-config";

export function AIReviewForm({ id, kind, revision, retry = false }: { id: string; kind: ReviewKind; revision: number; retry?: boolean }) {
  const [state, action, pending] = useActionState(retryAIReviewAction, {});
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="kind" value={kind} />
    <input type="hidden" name="revision" value={revision} />
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    <button className="button outline" disabled={pending}>{pending ? "Đang bắt đầu…" : retry ? "Kiểm tra lại bằng AI" : "Kiểm tra bằng AI"}</button>
  </form>;
}
