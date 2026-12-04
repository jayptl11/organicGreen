import type { ActionResult } from "@/app/actions";

export function ActionFeedback({ result, success }: { result: ActionResult; success?: string }) {
  if (result.error) return <p className="form-message error-message" role="alert">{result.error}</p>;
  if (result.success && success) return <p className="form-message success-message" role="status">{success}</p>;
  return null;
}
