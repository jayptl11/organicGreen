import { cache } from "react";
import { requireAdmin } from "./auth";
import { listAIPostRuns } from "./ai-post-store";
import { listUnanswered } from "./ai-store";
import { localCommunityCounts } from "./community-local";
import { demoLeads, demoListProducts } from "./local-store";
import { demoWebsiteArticles } from "./website-article-local";

export type AdminDashboardCounts = {
  newLeads: number;
  pendingPosts: number;
  pendingComments: number;
  pendingApplications: number;
  draftProducts: number;
  draftArticles: number;
  unansweredQuestions: number;
  failedAIRuns: number;
};

export const readAdminCounts = cache(async function readAdminCounts(admin?: Awaited<ReturnType<typeof requireAdmin>>): Promise<AdminDashboardCounts> {
  const session = admin ?? await requireAdmin();
  const aiCounts = Promise.all([
    listUnanswered().then((rows) => rows.length).catch(() => 0),
    listAIPostRuns().then((rows) => rows.filter((run) => run.state === "error").length).catch(() => 0),
  ]);

  if (session.demo) {
    const [unanswered, runs] = await aiCounts;
    const community = localCommunityCounts();
    const newLeads = demoLeads("new").length;
    const draftProducts = demoListProducts(false).filter((item) => !item.deleted_at && item.status === "draft").length;
    const draftArticles = demoWebsiteArticles({ status: "draft", offset: 0, limit: 1 }).count;
    return {
      newLeads,
      pendingPosts: community.pendingPosts,
      pendingComments: community.pendingComments,
      pendingApplications: community.pendingApplications,
      draftProducts,
      draftArticles,
      unansweredQuestions: unanswered,
      failedAIRuns: runs,
    };
  }

  const db = session.db;
  const countOf = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
    try {
      const { count, error } = await query;
      return error ? 0 : (count ?? 0);
    } catch {
      return 0;
    }
  };

  const [[unanswered, runs], newLeads, pendingPosts, pendingComments, pendingApplications, draftProducts, draftArticles] = await Promise.all([
    aiCounts,
    countOf(db.from("leads").select("id", { count: "exact", head: true }).eq("status", "new")),
    countOf(db.from("community_posts").select("id", { count: "exact", head: true }).eq("review_state", "pending")),
    countOf(db.from("community_comments").select("id", { count: "exact", head: true }).eq("status", "pending")),
    countOf(db.from("community_partner_applications").select("id", { count: "exact", head: true }).eq("status", "pending")),
    countOf(db.from("products").select("id", { count: "exact", head: true }).eq("status", "draft").is("deleted_at", null)),
    countOf(db.from("website_articles").select("id", { count: "exact", head: true }).eq("status", "draft")),
  ]);

  return {
    newLeads,
    pendingPosts,
    pendingComments,
    pendingApplications,
    draftProducts,
    draftArticles,
    unansweredQuestions: unanswered,
    failedAIRuns: runs,
  };
});
