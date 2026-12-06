"use client";

import { useActionState } from "react";
import { retryAIReviewAction } from "@/app/ai-actions";
import type { ReviewKind } from "@/lib/ai-config";

export function AIReviewForm({ id, kind, revision }: { id: string; kind: ReviewKind; revision: number }) {
  const [state, action, pending] = useActionState(retryAIReviewAction, {});
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="kind" value={kind} />
    <input type="hidden" name="revision" value={revision} />
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <button className="button outline" disabled={pending}>{pending ? "Đang gửi…" : "Kiểm tra lại bằng AI"}</button>
  </form>;
}
