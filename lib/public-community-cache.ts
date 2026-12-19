import { unstable_cache } from "next/cache";
import { communityFeed } from "./community-data";
import { communityPageSize, type Topic } from "./community";
import { localDemo } from "./config";

export const publicCommunityFeedTag = "og-community-feed";
export const publicCommunityJournalTag = "og-community-journal";

const cachedFeed = unstable_cache((topic?: Topic) => communityFeed({ topic, limit: communityPageSize + 1 }),
  [publicCommunityFeedTag], { tags: [publicCommunityFeedTag], revalidate: 30 });
const cachedJournal = unstable_cache(() => communityFeed({ limit: 3 }),
  [publicCommunityJournalTag], { tags: [publicCommunityJournalTag], revalidate: 60 });

export function readPublicCommunityFeed(topic: Topic | undefined, page: number, search?: string, popular?: boolean) {
  return page === 1 && !search && !popular && !localDemo() ? cachedFeed(topic)
    : communityFeed({ topic, search, popular, offset: (page - 1) * communityPageSize, limit: communityPageSize + 1 });
}

export function readPublicCommunityJournal() {
  return localDemo() ? communityFeed({ limit: 3 }) : cachedJournal();
}
