import type { ActionResult } from "@/app/actions";

export function ActionFeedback({ result, success }: { result: ActionResult; success?: string }) {
  if (result.error) return <p className="form-message error-message" role="alert">{result.error}</p>;
  const note = result.message || (result.success ? success : undefined);
  if (note) return <p className="form-message success-message" role="status">{note}</p>;
  return null;
}
